-- El modelo de pago (DeepSeek) se abre con un código (CODIGO_IA en el entorno).
-- codigo_ia: sha256 del código con el que lo abrió; si el código cambia, ya no coincide y se vuelve a cerrar.
ALTER TABLE usuarios ADD COLUMN codigo_ia bytea;
-- Intentos de código por día: pone el tope contra quien prueba códigos al azar.
ALTER TABLE uso_ia ADD COLUMN intentos_codigo int NOT NULL DEFAULT 0;
