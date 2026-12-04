import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';
import { Permissoes } from '@disk/shared';

const prisma = new PrismaClient();

async function main() {
  const admin = await prisma.perfil.upsert({
    where: { nome: 'Administrador' },
    update: { permissoes: Object.values(Permissoes) },
    create: { nome: 'Administrador', permissoes: Object.values(Permissoes) },
  });

  // Perfis iniciais sugeridos; ajuste na tela Controle de Acesso.
  const P = Permissoes;
  const perfis: Record<string, string[]> = {
    SAC: [P.CLIENTES_VER, P.CLIENTES_EDITAR, P.EVENTOS_VER, P.VENDAS_VER],
    Bilheteiro: [P.CLIENTES_VER, P.CLIENTES_EDITAR, P.EVENTOS_VER, P.VENDAS_VER, P.CAIXA_OPERAR],
    Financeiro: [P.EVENTOS_VER, P.VENDAS_VER, P.FINANCEIRO_VER, P.RELATORIOS_VER],
  };
  for (const [nome, permissoes] of Object.entries(perfis)) {
    await prisma.perfil.upsert({ where: { nome }, update: {}, create: { nome, permissoes } });
  }

  // Senha inicial vem do .env (SEED_ADMIN_SENHA). Troque no primeiro acesso.
  const senha = process.env.SEED_ADMIN_SENHA ?? 'admin123';
  await prisma.usuario.upsert({
    where: { login: 'admin' },
    update: {},
    create: {
      nome: 'Administrador',
      login: 'admin',
      senhaHash: await hash(senha, 10),
      perfilId: admin.id,
    },
  });

  await prisma.cliente.upsert({
    where: { cpf: '00000000191' },
    update: {},
    create: {
      nome: 'CLIENTE DE TESTE',
      cpf: '00000000191',
      email: 'teste@exemplo.com',
      celular: '41999999999',
      enderecos: {
        create: {
          rua: 'RUA EXEMPLO',
          numero: '100',
          bairro: 'CENTRO',
          cidade: 'CURITIBA',
          uf: 'PR',
          principal: true,
        },
      },
    },
  });

  console.log('Seed concluído.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
