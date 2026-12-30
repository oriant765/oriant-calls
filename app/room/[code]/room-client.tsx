"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AudioLines, ArrowLeft, Check, Copy, Headphones, Mic, MicOff, MonitorOff, MonitorUp, PhoneOff, PictureInPicture2, Users, Volume2 } from "lucide-react";

type RoomInfo = { title:string; host_name:string; people:number; max_participants:number };
type Participant = { id:string; participantId?:string; display_name:string; displayName?:string };
type SignalMessage = { type:string; from?:string; participantId?:string; displayName?:string; participants?:Participant[]; participant?:{participantId:string;displayName:string}; data?: RTCSessionDescriptionInit | RTCIceCandidateInit; message?:string };
type RemoteScreen = { id:string; stream:MediaStream };

export default function RoomClient({ code }: { code:string }) {
  const [room,setRoom]=useState<RoomInfo|null>(null);
  const [name,setName]=useState("");
  const [hasAccountUsername,setHasAccountUsername]=useState(false);
  const [joined,setJoined]=useState(false);
  const [muted,setMuted]=useState(false);
  const [participants,setParticipants]=useState<Participant[]>([]);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [copied,setCopied]=useState(false);
  const [voiceState,setVoiceState]=useState("Не подключено");
  const [localScreen,setLocalScreen]=useState<MediaStream|null>(null);
  const [remoteScreens,setRemoteScreens]=useState<RemoteScreen[]>([]);
  const ws=useRef<WebSocket|null>(null);
  const stream=useRef<MediaStream|null>(null);
  const pcs=useRef<Map<string,RTCPeerConnection>>(new Map());
  const participantId=useRef("");
  const participantToken=useRef("");
  const remoteAudio=useRef<Map<string,HTMLAudioElement>>(new Map());
  const pendingIce=useRef<Map<string,RTCIceCandidateInit[]>>(new Map());
  const displayStream=useRef<MediaStream|null>(null);
  const screenSenders=useRef<Map<string,RTCRtpSender>>(new Map());

  useEffect(()=>{
    let live=true;
    fetch("/api/auth/me",{cache:"no-store"}).then(r=>r.json()).then(d=>{if(live&&d.user?.username){setName(d.user.username);setHasAccountUsername(true)}}).catch(()=>{});
    fetch("/api/rooms/"+code,{cache:"no-store"}).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error||"Комната не найдена");if(live)setRoom(d.room)}).catch(e=>{if(live)setError(e.message)});
    return()=>{live=false};
  },[code]);

  useEffect(()=>{
    if(joined)return;
    let live=true;
    const refresh=async()=>{
      try{
        const response=await fetch("/api/rooms/"+code,{cache:"no-store"});
        const data=await response.json();
        if(response.ok&&live)setRoom(data.room);
      }catch{}
    };
    const timer=window.setInterval(refresh,5000);
    return()=>{live=false;window.clearInterval(timer)};
  },[code,joined]);

  useEffect(()=>{
    if(!joined||!participantToken.current)return;
    const heartbeat=()=>{void fetch("/api/rooms/"+code+"/heartbeat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({participantToken:participantToken.current})}).catch(()=>{})};
    heartbeat();
    const timer=window.setInterval(heartbeat,15000);
    return()=>window.clearInterval(timer);
  },[code,joined]);

  const send=useCallback((payload:Record<string,unknown>)=>{if(ws.current?.readyState===WebSocket.OPEN)ws.current.send(JSON.stringify(payload))},[]);

  const getPeer=useCallback((id:string)=>{
    const existing=pcs.current.get(id);if(existing)return existing;
    const pc=new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun1.l.google.com:19302"}]});
    stream.current?.getTracks().forEach(track=>pc.addTrack(track,stream.current!));
    const screenTransceiver=pc.addTransceiver("video",{direction:"sendrecv"});
    screenSenders.current.set(id,screenTransceiver.sender);
    const currentScreen=displayStream.current?.getVideoTracks()[0];
    if(currentScreen)void screenTransceiver.sender.replaceTrack(currentScreen).catch(()=>{});
    pc.onicecandidate=e=>{if(e.candidate)send({type:"ice",to:id,data:e.candidate.toJSON()})};
    pc.ontrack=e=>{
      if(e.track.kind==="video"){
        const screenStream=e.streams[0]||new MediaStream([e.track]);
        setRemoteScreens(current=>[...current.filter(item=>item.id!==id),{id,stream:screenStream}]);
        e.track.onended=()=>setRemoteScreens(current=>current.filter(item=>item.id!==id));
        return;
      }
      let audio=remoteAudio.current.get(id);
      if(!audio){audio=new Audio();audio.autoplay=true;remoteAudio.current.set(id,audio)}
      audio.srcObject=e.streams[0]||new MediaStream([e.track]);
      void audio.play().catch(()=>{});
    };
    pc.onconnectionstatechange=()=>{
      const states=[...pcs.current.values()].map(peer=>peer.connectionState);
      if(states.some(state=>state==="connected"))setVoiceState("Подключено");
      else if(states.some(state=>state==="connecting"))setVoiceState("Соединяем участников…");
      else if(states.length===0)setVoiceState("Ожидаем участников");
      if(pc.connectionState==="failed"||pc.connectionState==="closed"){pc.close();pcs.current.delete(id)}
    };
    pcs.current.set(id,pc);return pc;
  },[send]);

  const connectVoice=useCallback(async(token:string,signalingUrl:string)=>{
    if(!signalingUrl){setVoiceState("Сигналинг ещё не настроен");return}
    const socket=new WebSocket(signalingUrl+"?token="+encodeURIComponent(token));ws.current=socket;
    socket.onopen=()=>setVoiceState("Ожидаем участников");
    socket.onerror=()=>setVoiceState("Ошибка соединения");
    socket.onclose=()=>setVoiceState("Отключено");
    socket.onmessage=async event=>{
      let msg:SignalMessage;try{msg=JSON.parse(event.data)}catch{return}
      if(msg.type==="participants"){
        const existing=msg.participants||[];setParticipants([{id:participantId.current,display_name:name||"Вы"},...existing.map(p=>({id:p.participantId||p.id,display_name:p.displayName||p.display_name}))]);if(existing.length===0)setVoiceState("Ожидаем участников");
        for(const peer of existing){const id=peer.participantId||peer.id;if(participantId.current<id){const pc=getPeer(id);const offer=await pc.createOffer();await pc.setLocalDescription(offer);send({type:"offer",to:id,data:offer})}}
      } else if(msg.type==="participant-joined"&&msg.participant){setParticipants(p=>[...p.filter(x=>x.id!==msg.participant!.participantId),{id:msg.participant!.participantId,display_name:msg.participant!.displayName}]);setVoiceState("Соединяем участников…");const id=msg.participant.participantId;if(participantId.current<id){const pc=getPeer(id);const offer=await pc.createOffer();await pc.setLocalDescription(offer);send({type:"offer",to:id,data:offer})}}
      else if(msg.type==="participant-left"&&msg.participantId){pcs.current.get(msg.participantId)?.close();pcs.current.delete(msg.participantId);screenSenders.current.delete(msg.participantId);remoteAudio.current.get(msg.participantId)?.remove();remoteAudio.current.delete(msg.participantId);setRemoteScreens(current=>current.filter(item=>item.id!==msg.participantId));setParticipants(p=>p.filter(x=>x.id!==msg.participantId))}
      else if(msg.type==="offer"&&msg.from&&msg.data){const pc=getPeer(msg.from);await pc.setRemoteDescription(msg.data as RTCSessionDescriptionInit);const queued=pendingIce.current.get(msg.from)||[];for(const candidate of queued){try{await pc.addIceCandidate(candidate)}catch{}}pendingIce.current.delete(msg.from);const answer=await pc.createAnswer();await pc.setLocalDescription(answer);send({type:"answer",to:msg.from,data:answer})}
      else if(msg.type==="answer"&&msg.from&&msg.data){const pc=pcs.current.get(msg.from);if(pc){await pc.setRemoteDescription(msg.data as RTCSessionDescriptionInit);const queued=pendingIce.current.get(msg.from)||[];for(const candidate of queued){try{await pc.addIceCandidate(candidate)}catch{}}pendingIce.current.delete(msg.from)}}
      else if(msg.type==="ice"&&msg.from&&msg.data){const pc=getPeer(msg.from);if(pc.remoteDescription){try{await pc.addIceCandidate(msg.data as RTCIceCandidateInit)}catch{}}else{const queued=pendingIce.current.get(msg.from)||[];queued.push(msg.data as RTCIceCandidateInit);pendingIce.current.set(msg.from,queued)}}
      else if(msg.type==="error")setError(msg.message||"Ошибка голосовой комнаты");
    };
  },[getPeer,send]);

  async function join(){
    if(!name.trim()&&!hasAccountUsername)return;setBusy(true);setError("");
    try{
      const response=await fetch("/api/rooms/"+code,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({displayName:name.trim()})});
      const data=await response.json();if(!response.ok)throw new Error(data.error||"Не удалось войти в комнату");
      participantId.current=data.participant.id;
      participantToken.current=data.participantToken;
      setParticipants([{id:data.participant.id,display_name:data.participant.display_name}]);
      setJoined(true);
      try{stream.current=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});}
      catch{setVoiceState("Нет доступа к микрофону");}
      const tokenResponse=await fetch("/api/rooms/"+code+"/token",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({participantToken:data.participantToken})});
      const tokenData=await tokenResponse.json();if(!tokenResponse.ok)throw new Error(tokenData.error||"Не удалось получить доступ к голосовому серверу");
      await connectVoice(tokenData.token,tokenData.signalingUrl);
    }catch(e){setError(e instanceof Error?e.message:"Не удалось подключиться");}
    finally{setBusy(false)}
  }

  function toggleMute(){const next=!muted;setMuted(next);stream.current?.getAudioTracks().forEach(t=>t.enabled=!next)}
  async function toggleScreenShare(){
    if(displayStream.current){stopScreenShare();return}
    if(!navigator.mediaDevices?.getDisplayMedia){setError("Демонстрация экрана не поддерживается этим браузером.");return}
    try{
      const captured=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:{ideal:30,max:30}},audio:false});
      const track=captured.getVideoTracks()[0];
      if(!track){captured.getTracks().forEach(item=>item.stop());return}
      displayStream.current=captured;setLocalScreen(captured);
      await Promise.all([...screenSenders.current.values()].map(sender=>sender.replaceTrack(track).catch(()=>{})));
      track.addEventListener("ended",stopScreenShare,{once:true});
    }catch(e){if(e instanceof Error&&e.name!=="NotAllowedError")setError("Не удалось начать демонстрацию экрана.");}
  }
  function stopScreenShare(){
    const current=displayStream.current;displayStream.current=null;setLocalScreen(null);
    void Promise.all([...screenSenders.current.values()].map(sender=>sender.replaceTrack(null).catch(()=>{})));
    current?.getTracks().forEach(track=>track.stop());
  }
  function leave(){
    send({type:"leave",to:""});
    if(participantToken.current){void fetch("/api/rooms/"+code+"/leave",{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({participantToken:participantToken.current})})}
    participantToken.current="";stopScreenShare();ws.current?.close();pcs.current.forEach(pc=>pc.close());pcs.current.clear();screenSenders.current.clear();pendingIce.current.clear();remoteAudio.current.forEach(a=>{a.pause();a.srcObject=null});remoteAudio.current.clear();stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;setRemoteScreens([]);setJoined(false);setParticipants([]);setVoiceState("Не подключено")
  }
  async function copy(){try{await navigator.clipboard.writeText(window.location.href);setCopied(true);window.setTimeout(()=>setCopied(false),1500)}catch{setError("Не удалось скопировать ссылку")}}
  useEffect(()=>()=>{ws.current?.close();pcs.current.forEach(pc=>pc.close());stream.current?.getTracks().forEach(t=>t.stop());displayStream.current?.getTracks().forEach(t=>t.stop())},[]);

  if(error&&!room)return <main className="auth-page"><section className="auth-card"><h1>Комната недоступна</h1><p className="auth-sub">{error}</p><Link href="/" className="auth-switch">На главную</Link></section></main>;
  return <main className="room-page"><header className="room-page-head"><Link href="/" className="room-back"><ArrowLeft size={17}/> Oriant Calls</Link><button className="invite-button" onClick={copy}>{copied?<Check size={16}/>:<Copy size={16}/>} {copied?"Скопировано":"Скопировать ссылку"}</button></header>
    <section className="room-panel"><div className="eyebrow"><span className="pulse"/> ПРИГЛАШЕНИЕ В КОМНАТУ</div><h1>{room?.title||"Загрузка комнаты…"}</h1><p className="room-description">Создатель: {room?.host_name||"—"} · {joined?participants.length:(room?.people||0)} из {room?.max_participants||8} участников</p>
    {!joined?<div className="join-card"><div className="room-hero-icon"><Headphones size={27}/></div><h2>Присоединиться к разговору</h2><p>{hasAccountUsername?"Ваш ник аккаунта будет показан всем участникам.":"Введите имя, которое увидят остальные участники."}</p>{!hasAccountUsername&&<><label htmlFor="display-name">Ваше имя</label><input id="display-name" value={name} onChange={e=>setName(e.target.value)} maxLength={80} placeholder="Например, Алексей"/></>}{error&&<div className="auth-error">{error}</div>}<button className="primary-button modal-submit" disabled={(!name.trim()&&!hasAccountUsername)||busy||!room} onClick={()=>void join()}>{busy?"Подключаем…":"Войти в комнату"} <span>→</span></button><small>Браузер может запросить доступ к микрофону.</small></div>
    :<><div className="room-call-card"><div className="room-hero-icon"><AudioLines size={30}/></div><h2>{voiceState}</h2><p>Вы подключились к комнате {room?.title}</p><div className="room-participants">{participants.map(p=><div className="room-person" key={p.id}><span className="avatar">{p.display_name.slice(0,1).toUpperCase()}</span><span>{p.display_name}{p.id===participantId.current?" (вы)":""}</span></div>)}</div>
      {(localScreen||remoteScreens.length>0)&&<div className="screen-share-grid">{localScreen&&<ScreenTile name="Ваш экран" stream={localScreen} muted onPipUnsupported={()=>setError("Режим «картинка в картинке» не поддерживается этим браузером.")}/ >}{remoteScreens.map(item=><ScreenTile key={item.id} name={participants.find(p=>p.id===item.id)?.display_name||"Участник"} stream={item.stream} onPipUnsupported={()=>setError("Режим «картинка в картинке» не поддерживается этим браузером.")}/>)}</div>}
      <div className="room-call-controls"><button className={muted?"control muted":"control"} onClick={toggleMute}>{muted?<MicOff size={20}/>:<Mic size={20}/>}<span>{muted?"Включить микрофон":"Выключить микрофон"}</span></button><button className={localScreen?"control screen-active":"control"} onClick={()=>void toggleScreenShare()}>{localScreen?<MonitorOff size={20}/>:<MonitorUp size={20}/>}<span>{localScreen?"Остановить показ":"Демонстрация экрана"}</span></button><button className="control"><Volume2 size={20}/><span>Звук</span></button><button className="control leave" onClick={leave}><PhoneOff size={20}/><span>Выйти</span></button></div></div>{error&&<div className="auth-error">{error}</div>}</>}
    <div className="room-foot"><ShieldCheckIcon/> Подключение по уникальному приглашению · Голосовая связь использует WebRTC</div></section>
  </main>;
}

function ScreenTile({name,stream,muted=false,onPipUnsupported}:{name:string;stream:MediaStream;muted?:boolean;onPipUnsupported:()=>void}){
  const videoRef=useRef<HTMLVideoElement|null>(null);
  useEffect(()=>{const video=videoRef.current;if(video){video.srcObject=stream;void video.play().catch(()=>{})}return()=>{if(video)video.srcObject=null}},[stream]);
  async function togglePictureInPicture(){
    const video=videoRef.current;if(!video)return;
    try{
      if(document.pictureInPictureElement===video){await document.exitPictureInPicture();return}
      if(!document.pictureInPictureEnabled||!video.requestPictureInPicture){onPipUnsupported();return}
      await video.requestPictureInPicture();
    }catch{onPipUnsupported()}
  }
  return <article className="screen-share-tile"><div className="screen-share-video"><video ref={videoRef} autoPlay playsInline muted={muted}/><button type="button" className="pip-button" onClick={()=>void togglePictureInPicture()} title="Открыть в режиме «картинка в картинке»" aria-label={"Открыть трансляцию "+name+" в картинке в картинке"}><PictureInPicture2 size={16}/></button></div><div className="screen-share-caption"><MonitorUp size={14}/><span>{name}</span></div></article>;
}

function ShieldCheckIcon(){return <span aria-hidden="true">●</span>}
