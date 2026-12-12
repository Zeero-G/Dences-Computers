import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { database } from "../src/lib/db.ts";
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase(),
  password = process.env.ADMIN_PASSWORD;
if (!email || !password || password.length < 12)
  throw new Error(
    "Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters) in your terminal environment; do not send passwords in chat",
  );
const db = database();
try {
  await db.$transaction(async (tx) => {
    if (await tx.user.count({ where: { role: "admin" } }))
      throw new Error(
        "An admin already exists. Use the signed-in Team screen; bootstrap will not overwrite accounts.",
      );
    for (const [id, name] of [
      ["computer", "Dences Computers & Mobile"],
      ["mobile", "Dences Computers & Mobile"],
    ])
      await tx.shop.upsert({
        where: { id },
        update: {},
        create: {
          id,
          name,
          address: "201 / A Bandaranayake Mawatha, Ratnapura, Rathnapura 70000",
          phone: "",
        },
      });
    const id = randomUUID();
    await tx.user.create({
      data: {
        id,
        name: process.env.ADMIN_NAME ?? "Malan",
        email,
        emailVerified: true,
        role: "admin",
        accounts: {
          create: {
            id: randomUUID(),
            accountId: id,
            providerId: "credential",
            password: await hashPassword(password),
          },
        },
      },
    });
  });
  console.log(
    "Admin and both shops created. No sample products or stock were added.",
  );
} finally {
  await db.$disconnect();
}
