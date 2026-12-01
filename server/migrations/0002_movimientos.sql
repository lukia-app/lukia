-- Cada escritura toma un número nuevo: es el cursor de /sync y no depende del reloj del celular
CREATE SEQUENCE movimientos_version;

-- Sin nombres de personas: la contraparte solo vive en el celular
CREATE TABLE movimientos (
    id uuid PRIMARY KEY,
    usuario_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
    tipo text NOT NULL CHECK (tipo IN ('gasto', 'ingreso')),
    centimos integer NOT NULL CHECK (centimos > 0),
    categoria text NOT NULL,
    metodo text NOT NULL CHECK (metodo IN ('yape', 'plin', 'tarjeta', 'efectivo', 'otro')),
    origen text NOT NULL CHECK (origen IN ('notificacion', 'frase', 'manual', 'captura')),
    comercio text,
    nota text,
    fecha timestamptz NOT NULL,
    huella text,
    actualizado_en timestamptz NOT NULL,
    borrado boolean NOT NULL DEFAULT false,
    version bigint NOT NULL DEFAULT nextval('movimientos_version')
);

CREATE INDEX movimientos_usuario_version ON movimientos (usuario_id, version);
