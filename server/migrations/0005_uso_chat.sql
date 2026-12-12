-- Mensajes del chat con Lukia por día: tope aparte del de las frases y los comercios.
-- llamadas pasa a tener 0 por defecto: una fila que nace en el chat no llamó a la IA de frases
ALTER TABLE uso_ia ADD COLUMN chat int NOT NULL DEFAULT 0;
ALTER TABLE uso_ia ALTER COLUMN llamadas SET DEFAULT 0;
