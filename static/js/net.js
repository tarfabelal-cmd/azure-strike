export class Network {
  constructor({code,id,name,create,handlers}){
    this.code=code;this.id=id;this.name=name;this.create=create;this.handlers=handlers;
    this.token=sessionStorage.getItem('azure-room-'+code)||'';
    this.intentional=false;this.joined=false;this.deadline=0;this.pingTimer=0;
  }
  connect(){
    const protocol=location.protocol==='https:'?'wss:':'ws:';
    const socket=new WebSocket(`${protocol}//${location.host}/ws/${this.code}`);
    this.socket=socket;
    socket.addEventListener('open',()=>this.send({type:'join',id:this.id,name:this.name,create:this.create,token:this.token}));
    socket.addEventListener('message',event=>{
      let data;
      try{data=JSON.parse(event.data);}catch{this.handlers.error('Invalid message from server.');return;}
      if(data.type==='joined'){
        this.token=data.token;sessionStorage.setItem('azure-room-'+this.code,this.token);
        const reconnecting=this.joined;this.joined=true;this.create=false;this.deadline=0;
        this.handlers.status(reconnecting?'Reconnected.':'Connected.');
      }else if(data.type==='lobby')this.handlers.lobby(data);
      else if(data.type==='start')this.handlers.start(data);
      else if(data.type==='state')this.handlers.state(data);
      else if(data.type==='match_end')this.handlers.end(data);
      else if(data.type==='error')this.handlers.error(data.message);
      else if(data.type==='pong')this.handlers.ping(Math.max(0,Date.now()-data.sent));
      else this.handlers.event(data);
    });
    socket.addEventListener('close',()=>{
      if(this.intentional)return;
      if(!this.joined){this.handlers.status('Connection closed. Check the room code and try again.');return;}
      if(!this.deadline)this.deadline=Date.now()+14000;
      if(Date.now()>=this.deadline){this.handlers.error('Reconnect window expired.');this.handlers.disconnected();return;}
      this.handlers.status('Disconnected; attempting to reconnect…');
      this.retry=setTimeout(()=>this.connect(),1500);
    });
    socket.addEventListener('error',()=>this.handlers.status('Connection error.'));
    if(!this.pingTimer)this.pingTimer=setInterval(()=>this.send({type:'ping',sent:Date.now()}),5000);
  }
  send(message){if(this.socket?.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify(message));}
  close(){
    this.intentional=true;clearTimeout(this.retry);clearInterval(this.pingTimer);
    if(this.socket && this.socket.readyState<2)this.socket.close();
  }
}
