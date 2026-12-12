-- Mensajes del chat con Lukia por día: tope aparte del de las frases y los comercios
ALTER TABLE uso_ia ADD COLUMN chat int NOT NULL DEFAULT 0;
