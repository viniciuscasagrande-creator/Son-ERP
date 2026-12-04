import { BadRequestException, Module, Type } from '@nestjs/common';
import { documentoValido, somenteDigitos } from '@disk/shared';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { PrismaService } from '../prisma/prisma.service';
import { criarCadastroController } from './cadastro.controller';
import { CadastroService, ConfigCadastro } from './cadastro.service';
import {
  FormaPagamentoDto,
  GeneroDto,
  LocalDto,
  ModalidadeDto,
  ModoEntregaDto,
  PontoVendaDto,
  ProdutorDto,
} from './cadastros.dto';

type Dados = Record<string, unknown>;

const digitos = (v: unknown) => (typeof v === 'string' && somenteDigitos(v)) || null;

function cep(d: Dados) {
  if (d.cep === undefined) return;
  d.cep = digitos(d.cep);
  if (d.cep && (d.cep as string).length !== 8) throw new BadRequestException('CEP precisa ter 8 dígitos');
}

/** Preço percentual coerente com o tipo: inteira 100%, meia 50% (lei 12.933), gratuidade 0%. */
const PRECO_FIXO: Record<string, number> = { INTEIRA: 100, MEIA: 50, GRATUIDADE: 0 };

// Um item por cadastro (Configuração > abas no painel). A API usa o mesmo CadastroService para todos.
const cadastros: { rota: string; dto: Type<object>; cfg: ConfigCadastro }[] = [
  {
    rota: 'locais',
    dto: LocalDto,
    cfg: {
      modelo: 'local',
      entidade: 'Local',
      rotulo: 'o local',
      camposBusca: ['nome', 'cidade'],
      orderBy: { nome: 'asc' },
      normalizar: (d) => {
        cep(d);
        d.telefone = digitos(d.telefone);
        return d;
      },
    },
  },
  {
    rota: 'produtores',
    dto: ProdutorDto,
    cfg: {
      modelo: 'produtor',
      entidade: 'Produtor',
      rotulo: 'o produtor',
      camposBusca: ['nomeFantasia', 'razaoSocial', 'sigla'],
      orderBy: { nomeFantasia: 'asc' },
      mensagemDuplicado: 'Já existe um produtor com este CPF/CNPJ',
      normalizar: (d) => {
        d.documento = digitos(d.documento);
        if (d.documento && !documentoValido(d.documento as string)) {
          throw new BadRequestException('CPF ou CNPJ inválido');
        }
        d.telefone = digitos(d.telefone);
        return d;
      },
    },
  },
  {
    rota: 'pontos-venda',
    dto: PontoVendaDto,
    cfg: {
      modelo: 'pontoVenda',
      entidade: 'PontoVenda',
      rotulo: 'o ponto de venda',
      camposBusca: ['nome', 'cidade'],
      orderBy: { nome: 'asc' },
      include: { local: { select: { id: true, nome: true, cidade: true } } },
      nomeUnico: true,
      normalizar: (d) => {
        if (d.tipo === 'BILHETERIA_LOCAL' && !d.localId) {
          throw new BadRequestException('Bilheteria do local: escolha o local');
        }
        return d;
      },
    },
  },
  {
    rota: 'formas-pagamento',
    dto: FormaPagamentoDto,
    cfg: {
      modelo: 'formaPagamento',
      entidade: 'FormaPagamento',
      rotulo: 'a forma de pagamento',
      camposBusca: ['nome'],
      orderBy: [{ ordem: 'asc' }, { nome: 'asc' }],
      nomeUnico: true,
    },
  },
  {
    rota: 'modos-entrega',
    dto: ModoEntregaDto,
    cfg: {
      modelo: 'modoEntrega',
      entidade: 'ModoEntrega',
      rotulo: 'o modo de entrega',
      camposBusca: ['nome'],
      orderBy: [{ ordem: 'asc' }, { nome: 'asc' }],
      nomeUnico: true,
    },
  },
  {
    rota: 'generos',
    dto: GeneroDto,
    cfg: {
      modelo: 'genero',
      entidade: 'Genero',
      rotulo: 'o gênero',
      camposBusca: ['nome'],
      orderBy: { nome: 'asc' },
      nomeUnico: true,
    },
  },
  {
    rota: 'modalidades',
    dto: ModalidadeDto,
    cfg: {
      modelo: 'modalidadeModelo',
      entidade: 'ModalidadeModelo',
      rotulo: 'a modalidade',
      camposBusca: ['nome'],
      orderBy: [{ ordem: 'asc' }, { nome: 'asc' }],
      nomeUnico: true,
      normalizar: (d) => {
        const fixo = PRECO_FIXO[d.tipo as string];
        if (fixo !== undefined && d.percentualPreco !== fixo) {
          throw new BadRequestException(`Modalidade do tipo escolhido deve ter ${fixo}% do preço da inteira`);
        }
        if (d.tipo === 'PROMOCIONAL' && (d.percentualPreco === 0 || d.percentualPreco === 100)) {
          throw new BadRequestException('Promocional: use um percentual entre 1 e 99 (0 é gratuidade, 100 é inteira)');
        }
        return d;
      },
    },
  },
];

const token = (rota: string) => `cadastro:${rota}`;

@Module({
  controllers: cadastros.map((c) => criarCadastroController(c.rota, token(c.rota), c.dto)),
  providers: cadastros.map((c) => ({
    provide: token(c.rota),
    inject: [PrismaService, AuditoriaService],
    useFactory: (prisma: PrismaService, auditoria: AuditoriaService) =>
      new CadastroService(prisma, auditoria, c.cfg),
  })),
})
export class CadastrosModule {}
