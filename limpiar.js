import "dotenv/config";
import * as modulo from "./src/config/bd.js";

const prisma = modulo.default || modulo.prisma || modulo.db || modulo;

async function main() {
  await prisma.adeudoSancion.deleteMany();
  await prisma.devolucion.deleteMany();
  await prisma.prestamo.deleteMany();
  await prisma.solicitudMaterial.deleteMany();
  await prisma.bitacoraAcceso.deleteMany();
  await prisma.materialBibliografico.deleteMany();
  await prisma.usuario.deleteMany();
  console.log("Base limpia. Cuenta admin intacta.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });