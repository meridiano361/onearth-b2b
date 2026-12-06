CREATE TABLE "oe_benessere_prodotti" (
    "id" TEXT NOT NULL,
    "codice" TEXT,
    "barcode" TEXT,
    "fornitore" TEXT,
    "nome" TEXT NOT NULL,
    "formato" TEXT,
    "iva_perc" DOUBLE PRECISION NOT NULL DEFAULT 22,
    "costo_ii" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pvp_ii" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pvp_consigliato" DOUBLE PRECISION,
    "prezzi_confermati" BOOLEAN NOT NULL DEFAULT false,
    "foto_url" TEXT,
    "lotto" TEXT,
    "ingredienti" TEXT,
    "note" TEXT,
    "ordine" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "oe_benessere_prodotti_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "oe_benessere_fabbisogno_empori" (
    "prodotto_id" TEXT NOT NULL,
    "emporio" TEXT NOT NULL,
    "qta" INTEGER NOT NULL DEFAULT 0,
    "giacenza" INTEGER NOT NULL DEFAULT 0,
    "ordinato" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "oe_benessere_fabbisogno_empori_pkey" PRIMARY KEY ("prodotto_id","emporio")
);

ALTER TABLE "oe_benessere_fabbisogno_empori" ADD CONSTRAINT "oe_benessere_fabbisogno_empori_prodotto_id_fkey" FOREIGN KEY ("prodotto_id") REFERENCES "oe_benessere_prodotti"("id") ON DELETE CASCADE ON UPDATE CASCADE;
