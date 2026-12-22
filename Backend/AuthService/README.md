# Simple Auth Service

A Spring Boot service with PostgreSQL storage and BCrypt password hashing.
It provides registration, login, and sanitized public profile discovery.

## Run the application

1. Install Java 17+ and Maven.
2. Copy `.env.example` to `.env` and set the Render database credentials. AuthService and ChatService use the Singapore database.
3. Start the service from this directory:

```powershell
mvn spring-boot:run
```

The service starts at `http://localhost:8081`. `schema.sql` creates the AuthService
table on startup; Hibernate validates the resulting schema.

## Test with Postman

### Register a user

- Method: `POST`
- URL: `http://localhost:8081/register`
- Body: **raw** → **JSON**

```json
{
  "name": "Alex User",
  "email": "alex@example.com",
  "password": "mypassword123"
}
```

Expected: `201 Created` and `Registration successful`. Registering the same email
again returns `409 Conflict`.

### Log in

- Method: `POST`
- URL: `http://localhost:8081/login`
- Body: **raw** → **JSON**

```json
{
  "email": "alex@example.com",
  "password": "mypassword123"
}
```

Expected: `200 OK` and `Login successful`. A wrong password returns `401 Unauthorized`.
Passwords are stored as BCrypt hashes; the API never returns a password.

## Public people directory

`GET /api/users/search?name=Alex&limit=20` searches active users by a case-insensitive
name substring. The query requires at least two characters and returns at most 50
profiles. Public search and profile responses include work-profile fields only;
email and phone numbers are not returned.
