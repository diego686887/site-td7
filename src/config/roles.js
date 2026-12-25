// Fonte única da hierarquia. A ordem do array É a hierarquia (índice 0 = topo).
const R = (key, name, id, group) => Object.freeze({ key, name, id, group });
export const ROLES = Object.freeze([
  R('dono','Dono','1473453456105803896','Liderança'),
  R('00','00','1473453456105803895','Liderança'),
  R('01','01','1473453456105803894','Liderança'),
  R('02','02','1473453456105803893','Liderança'),
  R('03','03','1473453456105803892','Liderança'),
  R('braco_direito','Braço Direito','1473453456105803891','Braços'),
  R('braco_esquerdo','Braço Esquerdo','1473453456105803890','Braços'),
  R('gerente_geral','Gerente Geral','1473453456105803889','Gerência'),
  R('aux_gerente','Aux Gerente','1582205048509698098','Gerência'),
  R('gerente','Gerente','1473453456105803888','Gerência'),
  R('teste_gerente','Teste Gerente','1581174722618728541','Gerência'),
  R('resp_rec','Responsável REC','1473453456042758231','EQP Recrutadores'),
  R('aux_rec','Aux REC','1582204926929408071','EQP Recrutadores'),
  R('recrutador','Recrutador','1580735564062261309','EQP Recrutadores'),
  R('recrutador_teste','Recrutador Teste','1473453456042758230','EQP Recrutadores'),
  R('resp_elite','Responsável Elite','1473453455900283062','EQP Elite'),
  R('sub_resp_elite','Sub Responsável Elite','1580735861686014073','EQP Elite'),
  R('elite','Elite','1473453455841431559','EQP Elite'),
  R('fogueteiro','Fogueteiro','1580769431313846415','Baixo escalão'),
  R('vapor','Vapor','1580769374892072980','Baixo escalão'),
  R('cria','Cria','1473453456042758225','Baixo escalão'),
]);
export const roleByKey = new Map(ROLES.map((r, i) => [r.key, { ...r, rank: i }]));
export const roleById = new Map(ROLES.map((r, i) => [r.id, { ...r, rank: i }]));
/** Cargos reconhecidos de uma lista de IDs do Discord, do mais alto ao mais baixo. */
export const recognized = (ids = []) =>
  ids.map((id) => roleById.get(id)).filter(Boolean).sort((a, b) => a.rank - b.rank);
