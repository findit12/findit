import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { AllExceptionsFilter } from '../common/filters/http-exception.filter';
import { MailService } from '../mail/mail.service';
import { User } from '../users/user.entity';

// Integration test (Lab 7): a request goes through the whole stack, Express, guard, DTO validation,
// controller, service, TypeORM entity and a REAL PostgreSQL database. Nothing is replaced except
// the mail service, which would write HTML files on the disk.
//
// It needs its own database. Create it once (CREATE DATABASE findit_test;), then run:
//   DATABASE_URL=postgresql://postgres:<password>@localhost:5432/findit_test npm run test:integration
// The script applies the migrations first (npm run migration:run), then starts Jest. For safety, the test refuses to run on a database
// whose name does not end with "_test": it empties the tables of the users and announcements.

const databaseUrl = process.env.DATABASE_URL ?? '';
const databaseName = databaseUrl.split('/').pop()?.split('?')[0] ?? '';

const PASSWORD = 'Password123';
const AUTHOR_EMAIL = 'author@school.test';
const OTHER_EMAIL = 'other@school.test';

describe('Announcements API (integration, real PostgreSQL)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let placeId: number;
  let categoryId: number;
  let objectTypeId: number;
  let authorToken: string;
  let otherToken: string;

  // Fields of a lost object: no photo and no hidden detail are needed.
  const lostObject = (title: string) => ({
    type: 'lost',
    title,
    description: 'Lost during the integration test.',
    eventDate: '2026-10-10',
    categoryId: String(categoryId),
    objectTypeId: String(objectTypeId),
    placeId: String(placeId),
  });

  // PUT replaces the editable part, so the main fields are all sent (ReplaceAnnouncementDto).
  const replaceBody = (title: string) => {
    const { type: _type, ...fields } = lostObject(title);
    return { ...fields, categoryId, objectTypeId, placeId };
  };

  const createLost = (token: string, title: string) => {
    const req = request(app.getHttpServer())
      .post('/api/announcements')
      .set('Authorization', `Bearer ${token}`);
    for (const [name, value] of Object.entries(lostObject(title))) req.field(name, value);
    return req;
  };

  const signIn = async (email: string): Promise<string> => {
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password: PASSWORD });
    expect(res.status).toBe(200);
    return res.body.token as string;
  };

  beforeAll(async () => {
    if (!databaseName.endsWith('_test')) {
      throw new Error(
        `Refusing to run: DATABASE_URL must point to a database whose name ends with "_test" (got "${databaseName}").`,
      );
    }
    process.env.JWT_SECRET = 'integration-test-secret';

    // Every method of the mail service does nothing. "then" must stay undefined, otherwise the object
    // would look like a Promise and the application would wait for it forever.
    const mailStub = new Proxy(
      {},
      { get: (_target, name) => (name === 'then' || typeof name === 'symbol' ? undefined : async () => undefined) },
    );
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailService)
      .useValue(mailStub)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init(); // the reference lists (categories, places) are filled here
    dataSource = app.get(DataSource);

    const reference = await request(app.getHttpServer()).get('/api/reference-data');
    const category = reference.body.categories[0];
    categoryId = category.id;
    objectTypeId = category.objectTypes[0].id;
    placeId = reference.body.places[0].id;
  });

  beforeEach(async () => {
    await dataSource.query(
      'TRUNCATE announcements, announcement_matches, saved_searches, discussions, messages, claims, reports, audit_logs, auth_tokens, users RESTART IDENTITY CASCADE',
    );
    const users = dataSource.getRepository(User);
    const passwordHash = await bcrypt.hash(PASSWORD, 4);
    for (const email of [AUTHOR_EMAIL, OTHER_EMAIL]) {
      await users.save(users.create({ email, passwordHash, isVerified: true }));
    }
    authorToken = await signIn(AUTHOR_EMAIL);
    otherToken = await signIn(OTHER_EMAIL);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('creates an announcement, then returns it in the public list and by id', async () => {
    const created = await createLost(authorToken, 'Integration umbrella');
    expect(created.status).toBe(201);
    const id = created.body.announcement.id as number;
    expect(created.body.announcement.status).toBe('Open');

    // The row really is in PostgreSQL.
    const rows = await dataSource.query('SELECT title, status FROM announcements WHERE id = $1', [id]);
    expect(rows).toEqual([{ title: 'Integration umbrella', status: 'Open' }]);

    const list = await request(app.getHttpServer()).get('/api/announcements?page=1');
    expect(list.status).toBe(200);
    expect(list.body.meta.totalItems).toBe(1);
    expect(list.body.data[0].title).toBe('Integration umbrella');

    const one = await request(app.getHttpServer()).get(`/api/announcements/${id}`);
    expect(one.status).toBe(200);
    expect(one.body.announcement.id).toBe(id);
  });

  it('refuses invalid data with a 400 and saves nothing', async () => {
    const res = await createLost(authorToken, '');
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
    const [{ count }] = await dataSource.query('SELECT count(*)::int AS count FROM announcements');
    expect(count).toBe(0);
  });

  it('refuses a request without a token with a 401', async () => {
    const res = await request(app.getHttpServer()).post('/api/announcements').field('type', 'lost');
    expect(res.status).toBe(401);
  });

  it('lets only the author update it: 200 for the author, 403 for another user', async () => {
    const id = (await createLost(authorToken, 'Before')).body.announcement.id as number;

    const forbidden = await request(app.getHttpServer())
      .put(`/api/announcements/${id}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send(replaceBody('Hacked'));
    expect(forbidden.status).toBe(403);

    const updated = await request(app.getHttpServer())
      .put(`/api/announcements/${id}`)
      .set('Authorization', `Bearer ${authorToken}`)
      .send(replaceBody('After'));
    expect(updated.status).toBe(200);

    const rows = await dataSource.query('SELECT title FROM announcements WHERE id = $1', [id]);
    expect(rows[0].title).toBe('After');
  });

  it('deletes logically: 204, the row stays with the status Deleted, then 404 for the public', async () => {
    const id = (await createLost(authorToken, 'To delete')).body.announcement.id as number;

    const deleted = await request(app.getHttpServer())
      .delete(`/api/announcements/${id}`)
      .set('Authorization', `Bearer ${authorToken}`);
    expect(deleted.status).toBe(204);

    const rows = await dataSource.query('SELECT status FROM announcements WHERE id = $1', [id]);
    expect(rows).toEqual([{ status: 'Deleted' }]);

    const after = await request(app.getHttpServer()).get(`/api/announcements/${id}`);
    expect(after.status).toBe(404);
  });
});
