// Cronograma da Semana Zero — Encontro, diagnóstico e análise
// (Mentoria GCM Imperatriz, Método LJ)
// Seed permanente: vive no código e sobrevive a redeploy no Render gratuito.
// Documento completo: workspace/instagram/gcm-edital/cronograma-semana-zero.md
//
// Estrutura corrigida pelo mentor:
//   Sábado 09/01/2027  — encontro online de abertura e regras da mentoria.
//   Domingo 10/01/2027 — simulado diagnóstico lançado na plataforma.
//   Segunda a sexta     — análise do perfil, ficha, mapa de erros e metas.
//   O ciclo personalizado nasce da análise, não antes dela.
module.exports = {
  seedId: 'semana-zero-gcm-2027-01',
  title: 'Semana Zero — Encontro, diagnóstico e análise (09 a 15/01/2027)',
  startDate: '2027-01-09',
  items: [
    // Sábado, 09/01/2027 — encontro online com o mentor
    { id: '9902000000000101', day: 'Sábado', date: '2027-01-09', type: 'Outra', time: '1h30',
      content: '09/01 — Encontro online com o mentor: abertura da mentoria e regras do Método LJ (funcionamento, constância, metas, revisões e simulados mensais)' },
    { id: '9902000000000102', day: 'Sábado', date: '2027-01-09', type: 'Outra', time: '30 min',
      content: '09/01 — Plataforma na prática: acesso com o código do aluno, cronograma, metas, check diário, treino de questões, simulados e caderno de erros' },
    { id: '9902000000000103', day: 'Sábado', date: '2027-01-09', type: 'Outra', time: '20 min',
      content: '09/01 — Conduta e preparação do domingo: horário do simulado diagnóstico, material separado, água e banheiro antes de começar e check diário' },
    // Domingo, 10/01/2027 — simulado diagnóstico
    { id: '9902000000000104', day: 'Domingo', date: '2027-01-10', type: 'Simulado', time: '4 horas, sem pausar',
      content: '10/01 — Simulado diagnóstico: 80 questões na proporção do edital (Específicos 40, Português 15, Informática 10, Imperatriz 8, Raciocínio Lógico 7), marcando certeza, dúvida ou chute' },
    { id: '9902000000000105', day: 'Domingo', date: '2027-01-10', type: 'Outra', time: '30 min',
      content: '10/01 — Lançar o gabarito na plataforma questão a questão, com certeza, dúvida ou chute, e registrar tempo por disciplina e onde travou' },
    { id: '9902000000000106', day: 'Domingo', date: '2027-01-10', type: 'Outra', time: '10 min',
      content: '10/01 — Fechamento do domingo: conferir a entrega na plataforma e fazer o check diário' },
    // Segunda, 11/01/2027 — correção e mapa de erros
    { id: '9902000000000107', day: 'Segunda', date: '2027-01-11', type: 'Questões comentadas', time: '1h30 · completa 2h30',
      content: '11/01 — Correção comentada do diagnóstico: por que a correta está correta e por que cada distrator está errado' },
    { id: '9902000000000108', day: 'Segunda', date: '2027-01-11', type: 'Revisão', time: '45 min · completa 1 hora',
      content: '11/01 — Mapa de erros por disciplina e tema: falta de conteúdo, leitura apressada ou palavra trocada' },
    { id: '9902000000000109', day: 'Segunda', date: '2027-01-11', type: 'Outra', time: '30 min · completa 45 min',
      content: '11/01 — Caderno de erros: disciplina, tema, regra correta e motivo de cada erro, dúvida e chute' },
    // Terça, 12/01/2027 — ficha e rotina real
    { id: '9902000000000110', day: 'Terça', date: '2027-01-12', type: 'Outra', time: '40 min · completa 1 hora',
      content: '12/01 — Ficha da Semana Zero: rotina real, horas por dia, dias de estudo, horários possíveis e dificuldades declaradas' },
    { id: '9902000000000111', day: 'Terça', date: '2027-01-12', type: 'Teoria', time: '30 min · completa 40 min',
      content: '12/01 — Síntese do edital: pesos, corte de 48 acertos e ordem de prioridade das disciplinas' },
    { id: '9902000000000112', day: 'Terça', date: '2027-01-12', type: 'Lei seca', time: '40 min · completa 1 hora',
      content: '12/01 — Aquecimento leve de Específicos: Lei nº 13.022/2014, Estatuto Geral das Guardas Municipais, com destaque da palavra trocável' },
    // Quarta, 13/01/2027 — análise do perfil
    { id: '9902000000000113', day: 'Quarta', date: '2027-01-13', type: 'Revisão', time: '20 min · completa 30 min',
      content: '13/01 — Revisão de 24 horas: Lei nº 13.022/2014 e questões erradas do aquecimento' },
    { id: '9902000000000114', day: 'Quarta', date: '2027-01-13', type: 'Outra', time: '40 min · completa 1 hora',
      content: '13/01 — Análise do perfil com o mentor: leitura do diagnóstico, do mapa de erros e da ficha, com os temas que mais custaram ponto' },
    { id: '9902000000000115', day: 'Quarta', date: '2027-01-13', type: 'Questões comentadas', time: '40 min · completa 1 hora',
      content: '13/01 — Questões comentadas de aquecimento nos temas fracos do diagnóstico, com registro no caderno de erros' },
    // Quinta, 14/01/2027 — metas por disciplina
    { id: '9902000000000116', day: 'Quinta', date: '2027-01-14', type: 'Revisão', time: '20 min · completa 30 min',
      content: '14/01 — Revisão de 24 horas: temas fracos trabalhados na quarta e questões erradas' },
    { id: '9902000000000117', day: 'Quinta', date: '2027-01-14', type: 'Outra', time: '40 min · completa 1 hora',
      content: '14/01 — Metas de acertos por disciplina definidas a partir do diagnóstico e da rotina real de cada aluno' },
    { id: '9902000000000118', day: 'Quinta', date: '2027-01-14', type: 'Lei seca', time: '40 min · completa 1 hora',
      content: '14/01 — Aquecimento leve de Específicos: art. 144 da CF/88, segurança pública e Guardas Municipais' },
    // Sexta, 15/01/2027 — fechamento da análise
    { id: '9902000000000119', day: 'Sexta', date: '2027-01-15', type: 'Revisão', time: '20 min · completa 30 min',
      content: '15/01 — Revisão de 24 horas: art. 144 da CF/88 e questões erradas da quinta' },
    { id: '9902000000000120', day: 'Sexta', date: '2027-01-15', type: 'Outra', time: '40 min · completa 1 hora',
      content: '15/01 — Fechamento da análise: ficha completa, perfil definido, prioridades e carga horária semanal combinada' },
    { id: '9902000000000121', day: 'Sexta', date: '2027-01-15', type: 'Outra', time: '30 min · completa 45 min',
      content: '15/01 — Ciclo personalizado apresentado: o ciclo de estudos nasce da análise do perfil e começa na semana seguinte' },
  ],
  goals: [
    { id: '99020000000002a1', seedId: 'semana-zero-gcm-meta-encontro', type: 'Outra', dueDate: '2027-01-09',
      title: 'Semana Zero — encontro online de abertura com o mentor',
      description: 'Sábado, 09/01/2027: encontro online para apresentar as regras da mentoria e do Método LJ, o funcionamento da plataforma, constância, check diário, metas, revisões, simulados mensais e conduta. Sem simulado no sábado.' },
    { id: '99020000000002a2', seedId: 'semana-zero-gcm-meta-simulado', type: 'Outra', dueDate: '2027-01-10',
      title: 'Semana Zero — simulado diagnóstico de 80 questões',
      description: 'Domingo, 10/01/2027: 80 questões na proporção do edital, 4 horas sem pausar, marcando certeza, dúvida ou chute em todas, com lançamento do gabarito na plataforma no próprio domingo. Sem consultar material: o diagnóstico mede o ponto de partida real.' },
    { id: '99020000000002a3', seedId: 'semana-zero-gcm-meta-mapa-erros', type: 'Outra', dueDate: '2027-01-11',
      title: 'Semana Zero — mapa de erros e caderno de erros',
      description: 'Segunda, 11/01/2027: correção comentada do diagnóstico e classificação de cada erro, dúvida e chute em falta de conteúdo, leitura apressada ou palavra trocada, com os três temas que mais custaram ponto.' },
    { id: '99020000000002a4', seedId: 'semana-zero-gcm-meta-ficha', type: 'Outra', dueDate: '2027-01-12',
      title: 'Semana Zero — ficha do aluno e rotina real',
      description: 'Terça, 12/01/2027: rotina real, horas por dia, dias de estudo, horários possíveis e dificuldades declaradas. A ficha, somada ao diagnóstico, comanda a análise do perfil.' },
    { id: '99020000000002a5', seedId: 'semana-zero-gcm-meta-analise-perfil', type: 'Outra', dueDate: '2027-01-15',
      title: 'Semana Zero — análise do perfil e metas por disciplina',
      description: 'De quarta, 13/01, a sexta, 15/01/2027: análise do perfil de cada aluno a partir do diagnóstico, do mapa de erros e da ficha, com metas de acertos por disciplina. Referência mínima do corte: 48 acertos em 80. Mira inicial: Específicos 28/40, Português 11/15, Informática 7/10, Imperatriz 6/8 e Raciocínio Lógico 5/7. O ciclo personalizado nasce desta análise e começa na semana seguinte.' },
    { id: '99020000000002a6', seedId: 'semana-zero-gcm-meta-revisao-7d', type: 'Revisão 7d', dueDate: '2027-01-21',
      title: 'Revisão 7d — diagnóstico e aquecimentos da Semana Zero',
      description: 'Revisão de 7 dias: questões erradas do diagnóstico em 17/01, Lei nº 13.022/2014 em 19/01, temas fracos da quarta em 20/01 e art. 144 da CF/88 em 21/01. Questões novas do tema e conferência do caderno de erros.' },
    { id: '99020000000002a7', seedId: 'semana-zero-gcm-meta-revisao-30d', type: 'Revisão 30d', dueDate: '2027-02-13',
      title: 'Revisão 30d — diagnóstico e aquecimentos da Semana Zero',
      description: 'Revisão de 30 dias: questões erradas do diagnóstico em 09/02, Lei nº 13.022/2014 em 11/02, temas fracos da quarta em 12/02 e art. 144 da CF/88 em 13/02. Bloco misto com os temas da Semana Zero.' },
  ],
};
