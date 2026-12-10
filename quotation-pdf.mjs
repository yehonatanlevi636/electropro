const encoder = new TextEncoder();

function jpegPdf(pages) {
  const parts = [];
  const offsets = [0];
  let size = 0;
  function append(value) {
    const bytes = typeof value === 'string' ? encoder.encode(value) : value;
    parts.push(bytes);
    size += bytes.length;
  }
  function object(id, ...content) {
    offsets[id] = size;
    append(id + ' 0 obj\n');
    content.forEach(append);
    append('\nendobj\n');
  }
  append('%PDF-1.4\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, '<< /Type /Pages /Count ' + pages.length + ' /Kids [' +
    pages.map((_, i) => (3 + 3*i) + ' 0 R').join(' ') + '] >>');
  pages.forEach((jpeg, i) => {
    const id = 3 + 3*i;
    const paint = 'q 595.28 0 0 841.89 0 0 cm /PageImage Do Q\n';
    object(id, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /PageImage ' +
      (id+1) + ' 0 R >> >> /Contents ' + (id+2) + ' 0 R >>');
    object(id+1, '<< /Type /XObject /Subtype /Image /Width 1190 /Height 1684 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
      jpeg.length + ' >>\nstream\n', jpeg, '\nendstream');
    object(id+2, '<< /Length ' + paint.length + ' >>\nstream\n', paint, 'endstream');
  });
  const xref = size;
  append('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n');
  for (const offset of offsets.slice(1)) append(String(offset).padStart(10, '0') + ' 00000 n \n');
  append('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  return new Blob(parts, { type: 'application/pdf' });
}

export async function quotationPdf(model) {
  const canvas = document.createElement('canvas');
  canvas.width = 1190;
  canvas.height = 1684;
  const context = canvas.getContext('2d');
  const pages = [];
  const navy = '#132c41', teal = '#007980', pale = '#edf6f7', ink = '#273f51';
  const left = 62, right = 1128, width = right-left, bottom = 1552;
  const headers = ['מס׳','תיאור העבודה או החומר','יחידה','כמות','ליחידה','סה״כ'];
  const columns = [56,380,110,100,200,220];
  let y, mark;
  if (model.logo) {
    const image = new Image();
    image.src = model.logo;
    try { await image.decode(); mark = image; } catch { /* The document is usable without a logo. */ }
  }
  function box(x, top, w, h, color) {
    context.fillStyle = color;
    context.fillRect(x,top,w,h);
  }
  function text(value, x, top, {size=26,color=ink,weight=400,max=width,align='right'}={}) {
    context.font = weight+' '+size+'px Arial';
    context.fillStyle = color;
    context.direction = 'rtl';
    context.textAlign = align;
    context.textBaseline = 'top';
    context.fillText(String(value??''),x,top,max);
  }
  function wrap(value, max=width-36, size=26) {
    context.font = '400 '+size+'px Arial';
    const result = [];
    for (const paragraph of String(value??'').split('\n')) {
      let line='';
      for (const word of paragraph.split(/\s+/)) {
        let next=line?line+' '+word:word;
        if (line&&context.measureText(next).width>max) {
          result.push(line);
          next=word;
        }
        if (context.measureText(next).width>max) {
          let segment='';
          for (const character of next) {
            if(segment&&context.measureText(segment+character).width>max){
              result.push(segment);
              segment='';
            }
            segment+=character;
          }
          next=segment;
        }
        line=next;
      }
      result.push(line);
    }
    return result;
  }
  function startPage(first=false) {
    box(0,0,1190,1684,'#fff');
    const height=first?110:74;
    box(left,58,width,height,'#fff');
    box(left,58+height,width,4,teal);
    text(model.company,right,first?77:66,{size:first?43:29,color:navy,weight:700,max:mark?760:width});
    if(!first)text(model.title+'  '+model.reference,right,100,{size:20,color:ink,max:mark?760:width});
    if(mark){
      const slot=first?100:64,scale=Math.min(225/mark.width,slot/mark.height);
      context.drawImage(mark,left+(225-mark.width*scale)/2,58+(height-mark.height*scale)/2,mark.width*scale,mark.height*scale);
    }
    y=58+height+28;
  }
  function endPage() {
    box(left,1584,width,2,'#cbdde1');
    text('הצעת מחיר בלבד · אינה חשבונית מס או קבלה',right,1600,{size:20,color:ink});
    text(String(pages.length+1),left,1600,{size:20,color:ink,align:'left'});
    pages.push(Uint8Array.from(atob(canvas.toDataURL('image/jpeg',.93).split(',')[1]), c=>c.charCodeAt(0)));
  }
  function room(height) {
    if(y+height<=bottom)return false;
    endPage();startPage();
    return true;
  }
  function tableHeader() {
    room(97);
    box(left,y,width,46,navy);
    let x=right;
    columns.forEach((w,i)=>{
      text(headers[i],x-10,y+10,{size:22,color:'#fff',weight:700,max:w-18});
      x-=w;
    });
    y+=46;
  }
  function block(label,value) {
    if(!value)return;
    room(78);
    text(label,right,y,{color:teal,size:23,weight:700});
    y+=34;
    for(const line of wrap(value)){
      room(35);text(line,right,y);y+=34;
    }
    y+=21;
  }

  startPage(true);
  text(model.title,right,y,{size:65,weight:700,color:navy});
  text(model.reference,left,y+17,{align:'left',size:24,color:teal,weight:700,max:460});
  y+=78;
  text(model.dates,right,y,{size:23});y+=50;
  if(model.draft){
    box(left,y,width,44,'#fff0c8');
    text('טיוטה · פרטי ההצעה טרם הושלמו',right-14,y+9,{size:22,weight:700});
    y+=61;
  }
  // Side-by-side parties when they fit; long content flows across pages.
  const partyWidth=(width-24)/2;
  const parties=[['פרטי העסק',model.contact],['לכבוד',model.recipient]].filter(([,v])=>String(v??'').trim());
  const partyLines=parties.map(([k,v])=>[k,wrap(v,partyWidth-36,23)]);
  const partyHeight=Math.max(0,...partyLines.map(([,lines])=>lines.length))*30+66;
  if(parties.length&&partyHeight<=480){
    room(partyHeight+20);
    partyLines.forEach(([label,lines],i)=>{
      const w=parties.length===1?width:partyWidth, x=right-w-i*(partyWidth+24);
      box(x,y,w,partyHeight,'#f3f7f9');
      text(label,x+w-18,y+14,{size:23,color:teal,weight:700,max:w-36});
      lines.forEach((line,n)=>text(line,x+w-18,y+48+n*30,{size:23,max:w-36}));
    });
    y+=partyHeight+22;
  }else for(const [label,value] of parties)block(label,value);
  block('פרויקט',model.project);

  tableHeader();
  if(!model.rows.length) {
    box(left,y,width,52,pale);
    text('טרם נוספו פריטים',right-12,y+12);y+=52;
  }
  model.rows.forEach((row,index)=>{
    const description=wrap(row[1],columns[1]-20,25);
    let line=0;
    while(line<description.length){
      const remaining=description.length-line;
      if(room(51))tableHeader();
      const count=Math.min(remaining,Math.floor((bottom-y-19)/32));
      if(count<1){endPage();startPage();tableHeader();continue}
      const height=count*32+19;
      box(left,y,width,height,index%2===0?'#f3f7f9':'#fff');
      box(left,y+height-1,width,1,'#d7e2e7');
      let x=right;
      columns.forEach((w,col)=>{
        if(col===1)description.slice(line,line+count).forEach((part,n)=>
          text(part,x-10,y+9+n*32,{size:25,max:w-20}));
        else if(line===0)text(row[col],x-10,y+9,{size:24,max:w-20,weight:col===5?700:400});
        else if(col===0)text(row[0],x-10,y+9,{size:18,max:w-20});
        x-=w;
      });
      y+=height;
      line+=count;
    }
  });

  const totalWidth=600, totalLeft=left, totalRight=totalLeft+totalWidth;
  y+=26;room(model.amounts.length*39+78);
  for(const [label,value] of model.amounts){
    box(totalLeft,y,totalWidth,39,pale);
    text(label,totalRight-15,y+7,{size:23,max:260});
    text(value,totalLeft+15,y+7,{size:23,align:'left',max:200});
    y+=39;
  }
  box(totalLeft,y,totalWidth,68,navy);
  text(model.totalLabel||'סה״כ לתשלום',totalRight-15,y+14,{size:25,color:'#fff',weight:700,max:340});
  text(model.total,totalLeft+15,y+13,{size:29,color:'#fff',weight:700,align:'left',max:210});
  y+=94;
  if(model.conditions.length){room(110);text('תנאים והערות',right,y,{size:29,color:navy,weight:700});y+=42;for(const [label,value] of model.conditions)block(label,value);}
  endPage();
  return jpegPdf(pages);
}
