import { useEffect, useRef, useState } from "react";
import { useVoiceIntake, type VoiceAnswer } from "@workspace/api-client-react";
import { FIELDS, type Draft, type FieldKey } from "@/lib/intake";

export function VoiceHelper({draft, field, onApply}: {draft:Draft; field:FieldKey|null; onApply:(changes: {field:FieldKey;value:string}[])=>void}) {
  const api = useVoiceIntake();
  const recorder = useRef<MediaRecorder|null>(null);
  const stream = useRef<MediaStream|null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>|null>(null);
  const generation = useRef(0);
  const [recording,setRecording] = useState(false);
  const [starting,setStarting] = useState(false);
  const [error,setError] = useState("");
  const [result,setResult] = useState<VoiceAnswer|null>(null);
  const [snapshot,setSnapshot] = useState<Draft>(draft);
  const [applied,setApplied] = useState(false);
  const stopTracks = () => {stream.current?.getTracks().forEach(t=>t.stop()); if(timer.current) clearTimeout(timer.current);};
  useEffect(()=>()=>{generation.current++; if(recorder.current?.state==="recording"){recorder.current.onstop=null;recorder.current.stop();} stopTracks();},[]);
  const start = async () => {
    setError(""); setStarting(true); setResult(null); setApplied(false);
    const token = ++generation.current;
    try {
      if(!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error("This browser cannot record audio. Please use a recent browser or type below.");
      const mic = await navigator.mediaDevices.getUserMedia({audio:true});
      if(token!==generation.current){mic.getTracks().forEach(t=>t.stop());return;}
      stream.current=mic;
      const mime = ["audio/webm;codecs=opus","audio/mp4","audio/webm"].find(t=>MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(mic,mime?{mimeType:mime}:undefined);
      recorder.current=rec;
      const chunks: BlobPart[]=[];
      let bytes=0;
      const current={...draft};
      setSnapshot(current);
      rec.ondataavailable=e=>{chunks.push(e.data);bytes+=e.data.size;if(bytes>5_000_000 && rec.state==="recording")rec.stop();};
      rec.onerror=()=>{setError("Recording failed. Please try again.");stopTracks();setRecording(false);};
      rec.onstop=async()=>{
        stopTracks();setRecording(false);
        if(token!==generation.current)return;
        try {
          const blob=new Blob(chunks,{type:rec.mimeType});
          if(!blob.size || blob.size>6_000_000)throw new Error("Please record a shorter message.");
          const audio=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=()=>reject(new Error("Could not read the recording."));reader.readAsDataURL(blob);});
          const response=await api.mutateAsync({data:{audio,context:{...current,currentField:field??""}}});
          if(token===generation.current)setResult(response);
        } catch(e){if(token===generation.current)setError(e instanceof Error && e.message.includes("shorter")?e.message:"Voice helper couldn't process that. Please try again or type below. Your form is unchanged.");}
      };
      rec.start(1000);setRecording(true);
      timer.current=setTimeout(()=>{if(rec.state==="recording")rec.stop();},60000);
    } catch(e){stopTracks();setError(e instanceof Error && e.name==="NotAllowedError"?"Microphone access was denied. Allow microphone access in your browser, or type below.":e instanceof Error?e.message:"Microphone unavailable.");}
    finally {setStarting(false);}
  };
  const conflict=result?.changes.some(c=>draft[c.field]!==snapshot[c.field]);
  return <section className="border-b border-sidebar-border p-4 space-y-3 text-sm" aria-label="Voice mode">
    <p className="font-semibold">Speak instead of typing</p>
    <p className="text-xs opacity-75">Use fictional demo details. Audio is sent to the AI helper, not saved by this app. Speak for up to one minute, then review before filling.</p>
    <div className="flex gap-2">
      <button type="button" className="rounded-lg bg-sidebar-primary text-sidebar-primary-foreground px-4 py-3 font-semibold disabled:opacity-50" disabled={starting||api.isPending} onClick={()=>recording?recorder.current?.stop():void start()}>
        {starting?"Opening microphone…":recording?"Stop & review":api.isPending?"Listening to your message…":"Start speaking"}
      </button>
      {recording&&<button type="button" className="underline" onClick={()=>{generation.current++;recorder.current?.stop();stopTracks();setRecording(false);}}>Cancel</button>}
    </div>
    <div aria-live="polite">{recording&&<p>Recording… tell me about your project.</p>}{error&&<p role="alert">{error}</p>}</div>
    {result&&<div className="space-y-3 max-h-64 overflow-y-auto">
      <p><strong>I heard:</strong> {result.transcript}</p>
      <p>{result.answer}</p>
      {result.audio?<audio controls autoPlay src={`data:audio/mp3;base64,${result.audio}`} className="w-full" aria-label="Helper spoken reply"/>:<p className="text-xs">Spoken playback is unavailable. The reply is shown above.</p>}
      {!applied&&result.changes.map((c,i)=><label key={i} className="block">{FIELDS[c.field].label}
        <span className="block text-xs opacity-70">Currently: {draft[c.field]||"Empty"}</span>
        <input className="w-full rounded bg-sidebar-accent p-2" value={c.value} maxLength={FIELDS[c.field].maxLength??1500} onChange={e=>setResult({...result,changes:result.changes.map((v,j)=>j===i?{...v,value:e.target.value}:v)})}/>
      </label>)}
      {conflict&&!applied&&<p role="alert">These fields changed while we were listening. Record again to avoid overwriting newer answers.</p>}
      {!applied&&result.changes.length>0&&<div className="flex gap-3"><button disabled={conflict} className="rounded bg-sidebar-primary text-sidebar-primary-foreground px-3 py-2 disabled:opacity-40" onClick={()=>{onApply(result.changes);setApplied(true);}}>Confirm & fill form</button><button className="underline" onClick={()=>setResult(null)}>Discard</button></div>}
      {applied&&<p role="status">Added to your draft. Review the form’s checks before continuing.</p>}
    </div>}
  </section>;
}
