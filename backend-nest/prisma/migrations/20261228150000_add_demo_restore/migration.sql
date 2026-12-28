-- CreateTable
CREATE TABLE "demo_restore" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "restoredOn" DATE,

    CONSTRAINT "demo_restore_pkey" PRIMARY KEY ("id")
);

-- Sign-ins lock this row, so it has to exist before the first of them
INSERT INTO "demo_restore" ("id") VALUES (1);
