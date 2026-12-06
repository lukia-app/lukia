-- Cuántas veces llamó cada usuario a la IA en un día de Lima: pone el tope diario
CREATE TABLE uso_ia (
    usuario_id uuid REFERENCES usuarios (id) ON DELETE CASCADE,
    dia date,
    llamadas int NOT NULL,
    PRIMARY KEY (usuario_id, dia)
);
