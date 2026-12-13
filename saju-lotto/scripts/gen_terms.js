const A=require('astronomy-engine');const fs=require('fs');const path=require('path');
const out=[];const Y0=1899,Y1=2101;
for(let y=Y0;y<=Y1;y++)for(let k=0;k<12;k++){
  const lon=(285+30*k)%360;
  const t=A.SearchSunLongitude(lon,new Date(Date.UTC(y,k,1)),25);
  if(!t)throw new Error('no term '+y+' '+k);
  out.push(Math.round(t.date.getTime()/60000));
}
fs.writeFileSync(path.join(__dirname,'../src/terms.json'),JSON.stringify({y0:Y0,t:out}));
const show=(y,k)=>new Date(out[(y-Y0)*12+k]*60000+9*3600e3).toISOString().slice(0,16);
console.log('입춘2025',show(2025,1),'입춘2026',show(2026,1),'소한2000',show(2000,0),'입춘2024',show(2024,1));
