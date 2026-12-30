# Plataforma da Mentoria LJ — versão web independente

Link direto no navegador. O aluno entra **só com o código de acesso individual**, sem instalar Muse nem criar conta. Você, mentor, cadastra mentorias por concurso (PPPE, GCM Imperatriz e futuras), alunos, disciplinas e simulados.

**Não estude para uma prova, estude para a vida.** · @ljconcursospoliciais

## O que já funciona

- **Mentorias por concurso**: criar quantas quiser, cada aluno dentro da sua.
- **Aluno com código individual**: gerado na ficha, mostrado uma única vez, guardado com hash (scrypt). Dá para gerar novo código ou revogar.
- **Simulado em três caminhos**:
  1. **PDF para baixar**: prova, folha de respostas, discursiva/redação e materiais.
  2. **Responder na plataforma**: questões cadastradas, gabarito comentado só depois da entrega.
  3. **Marcar gabarito (obrigatório para medir)**: questão 1 até a última, só letra + certeza/dúvida/chute. Correção imediata, desempenho por matéria e caderno de erros.
- **Gabarito oficial cadastrado uma vez** pelo mentor, com matéria por faixa (ex.: `1-15 Português; 16-60 Específicos`).
- **Segurança**: a letra correta nunca é enviada ao aluno antes da entrega; aluno só vê os próprios dados e os simulados da mentoria dele.

## Rodar local (teste)

Requer Node.js 18+ (sem nenhuma dependência para instalar):

```bash
cd plataforma-mentoria-lj-web
MENTOR_PASSWORD="escolha-uma-senha-forte" node server.js
# abra http://localhost:3000
```

Senha padrão do mentor se não definir `MENTOR_PASSWORD`: `lj-mentor-2027` — **troque antes de publicar**.

Dados ficam em `data/db.json` e PDFs em `uploads/`. Faça backup dessas duas pastas.

## Publicar (para o aluno acessar pelo link)

Falta só escolher a hospedagem. Opções gratuitas/baratas que rodam Node.js:

| Opção | Custo | Observação |
|---|---|---|
| **Render** (render.com) | Grátis p/ começar | Sobe do GitHub; plano grátis "dorme" após inatividade e o disco é temporário — dados/PDFs podem se perder em redeploy. Bom para teste com aluno real. |
| **Railway** (railway.app) | ~US$ 5/mês | Disco persistente (volume) para `data/` e `uploads/`. Simples. |
| **Fly.io** (fly.io) | ~US$ 2–5/mês | Volume persistente; um pouco mais técnico. |
| **VPS** (Hetzner, Contabo, Hostinger) | R$ 25–50/mês | Controle total, dados persistentes, seu domínio. Recomendado quando a turma crescer. |

Em qualquer uma: defina a variável `MENTOR_PASSWORD`, comando de início `npm start`, e garanta disco persistente para `data/` e `uploads/` (ou backup frequente). Domínio próprio (ex.: `mentoria.ljconcursospoliciais.com.br`) é opcional e pode apontar para a hospedagem depois.

> Nada foi publicado ainda e nenhuma conta foi criada. A publicação depende da sua escolha de hospedagem (e domínio, se quiser).
