CREATE TABLE usuarios (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    google_sub text NOT NULL UNIQUE,
    correo text NOT NULL,
    creado_en timestamptz NOT NULL DEFAULT now()
);

-- Solo se guarda el hash del token: si alguien lee la base, no puede entrar como el usuario
CREATE TABLE sesiones (
    token_hash bytea PRIMARY KEY,
    usuario_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
    creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sesiones_usuario_id ON sesiones (usuario_id);
