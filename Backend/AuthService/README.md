# Simple Auth Service

A beginner-friendly Spring Boot service with PostgreSQL storage and BCrypt password hashing.
It contains only five Java classes and provides registration and login endpoints.

## Run the application

1. Install Java 17+, Maven, and PostgreSQL.
2. Create a PostgreSQL database called `auth_service`.
3. Set your database password and start the service in PowerShell:

```powershell
$env:DB_URL = "jdbc:postgresql://localhost:5432/auth_service"
$env:DB_USERNAME = "postgres"
$env:DB_PASSWORD = "your-postgres-password"
mvn spring-boot:run
```

The service starts at `http://localhost:8081`. The database tables are created or
updated automatically by JPA.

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
