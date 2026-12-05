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
    Financeiro: [P.EVENTOS_VER, P.VENDAS_VER, P.FINANCEIRO_VER, P.FINANCEIRO_EDITAR, P.RELATORIOS_VER],
    // Para usuários do tipo Produtor: o resto vem das permissões por evento (aba Produtores).
    Produtor: [P.EVENTOS_VER, P.VENDAS_VER, P.FINANCEIRO_VER, P.TICKET_CORTESIA, P.TICKET_PROMOTOR, P.TICKET_VALIDAR],
    // Equipe da porta do evento: só a tela Portaria.
    Portaria: [P.TICKET_VALIDAR],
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

  // ---------- Cadastros base (fase 3): itens vistos no Sige. Ajuste em Configuração. ----------
  // upsert com update vazio: rodar o seed de novo não desfaz o que foi editado na tela.
  const pontos = [
    { nome: 'Site', tipo: 'ONLINE' as const },
    { nome: 'SAC', tipo: 'SAC' as const },
    { nome: 'Diskingressos Curitiba', tipo: 'LOJA' as const, cidade: 'Curitiba', uf: 'PR' },
  ];
  for (const p of pontos) await prisma.pontoVenda.upsert({ where: { nome: p.nome }, update: {}, create: p });

  const formas = [
    { nome: 'Dinheiro', tipo: 'DINHEIRO' as const, ordem: 1 },
    { nome: 'Crédito', tipo: 'CREDITO' as const, ordem: 2 },
    { nome: 'Débito', tipo: 'DEBITO' as const, ordem: 3 },
    { nome: 'PIX', tipo: 'PIX' as const, ordem: 4 },
  ];
  for (const f of formas) await prisma.formaPagamento.upsert({ where: { nome: f.nome }, update: {}, create: f });

  const entregas = [
    { nome: 'E-ticket', tipo: 'E_TICKET' as const, ordem: 1 },
    { nome: 'Impresso em casa', tipo: 'IMPRESSO_EM_CASA' as const, ordem: 2 },
    { nome: 'Retirada na bilheteria', tipo: 'RETIRADA' as const, ordem: 3 },
  ];
  for (const e of entregas) await prisma.modoEntrega.upsert({ where: { nome: e.nome }, update: {}, create: e });

  const generos = ['Rock', 'Sertanejo', 'MPB', 'Pop', 'Eletrônica', 'Gospel', 'Teatro', 'Stand-up', 'Infantil', 'Dança', 'Festival'];
  for (const nome of generos) await prisma.genero.upsert({ where: { nome }, update: {}, create: { nome } });

  const meia = { tipo: 'MEIA' as const, percentualPreco: 50, percentualMaximo: 40 };
  const modalidades = [
    { nome: 'Inteira', tipo: 'INTEIRA' as const, percentualPreco: 100, ordem: 1 },
    { nome: 'Estudante', ...meia, documentoExigido: 'Carteira de estudante (CIE) válida', ordem: 2 },
    { nome: 'Idoso', ...meia, percentualMaximo: null, documentoExigido: 'Documento com foto (60 anos ou mais)', ordem: 3 },
    { nome: 'Professor', ...meia, percentualMaximo: null, documentoExigido: 'Comprovante de professor da rede pública', ordem: 4 },
    { nome: 'PcD', ...meia, documentoExigido: 'Cartão de benefício ou laudo; acompanhante também paga meia', ordem: 5 },
    { nome: 'ID Jovem', ...meia, documentoExigido: 'Carteira ID Jovem válida', ordem: 6 },
    { nome: 'Criança', tipo: 'PROMOCIONAL' as const, percentualPreco: 50, ordem: 7 },
  ];
  for (const m of modalidades) await prisma.modalidadeModelo.upsert({ where: { nome: m.nome }, update: {}, create: m });

  console.log('Seed concluído.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
