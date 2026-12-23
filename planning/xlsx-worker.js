/* Lit un fichier Excel à l'écart de la page (sécurité). Reçoit le fichier, renvoie chaque feuille en texte. */
importScripts("xlsx.full.min.js");
onmessage=function(ev){try{
  var wb=XLSX.read(new Uint8Array(ev.data),{type:"array",cellDates:true}),out=[];
  wb.SheetNames.slice(0,20).forEach(function(n){out.push({name:String(n).slice(0,60),csv:XLSX.utils.sheet_to_csv(wb.Sheets[n],{FS:";",blankrows:false,dateNF:"yyyy-mm-dd"}).trim().slice(0,60000)})});
  postMessage({sheets:out})}catch(e){postMessage({err:"format"})}};
