export class HttpError extends Error{constructor(status,message,extra={}){super(message);this.status=status;this.extra=extra}}
export const isDate=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;
export const isTime=s=>typeof s==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const period=t=>(t<"12:00"?"manha":"tarde");
export function urgency(o,cfg,today){
  if(o.status==="concluido")return null;
  const d=Math.round((Date.parse(o.deadline)-Date.parse(today))/864e5);
  return d<=cfg.red?"red":d<=cfg.orange?"orange":d<=cfg.yellow?"yellow":"green";
}
export const PRIORITIES=["urgente","media","baixa"];
export function validateOrder(b,fallback="media"){
  const description=String(b.description??"").trim();
  if(!description)throw new HttpError(400,"Informe a descrição");
  if(description.length>200||String(b.location??"").length>200||String(b.notes??"").length>2000)throw new HttpError(400,"Texto longo demais (descrição e local: 200 caracteres; observações: 2000)");
  if(!["laminado","verniz","nenhum"].includes(b.adhesive)||!["com","sem"].includes(b.cut))throw new HttpError(400,"Selecione adesivo e recorte");
  if(!isDate(b.deadline))throw new HttpError(400,"Prazo inválido");
  const priority=b.priority===undefined||b.priority===null||b.priority===""?fallback:b.priority;
  if(!PRIORITIES.includes(priority))throw new HttpError(400,"Prioridade inválida");
  const quantity=Number.parseInt(b.quantity||1,10),value=Number(b.value||0);
  if(!(quantity>0)||!Number.isFinite(value)||value<0)throw new HttpError(400,"Quantidade ou valor inválido");
  return{description,quantity,value,deadline:b.deadline,location:String(b.location??""),adhesive:b.adhesive,cut:b.cut,notes:String(b.notes??""),priority};
}
export const ALLOWED={jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",gif:"image/gif",webp:"image/webp",pdf:"application/pdf",doc:"application/msword",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",xls:"application/vnd.ms-excel",xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",txt:"text/plain",csv:"text/csv",zip:"application/zip"};
export const CATS=["local","referencia","execucao","concluido","outros"],MAX_FILE=15*1024*1024;
