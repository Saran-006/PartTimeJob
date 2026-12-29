CREATE TABLE IF NOT EXISTS public."user" (
    id VARCHAR(64) PRIMARY KEY,
    display_name VARCHAR(100) NOT NULL,
    email VARCHAR(320) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    phone VARCHAR(30),
    avatar_url VARCHAR(2048),
    bio VARCHAR(300) NOT NULL DEFAULT '',
    headline VARCHAR(150),
    location VARCHAR(150),
    education VARCHAR(200),
    institution VARCHAR(200),
    experience VARCHAR(500),
    skills TEXT[] NOT NULL DEFAULT '{}',
    profile_complete BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS auth_users_email_unique_idx
    ON public."user" (lower(email));

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS auth_users_display_name_trgm_idx
    ON public."user" USING GIN (lower(display_name) gin_trgm_ops);
