// Excel parity engine; preliminary three-phase transformer + cable model.
export function calculateShortCircuit({voltage,lossKW,transformerKVA,ukPercent,material,lengthM,parallel=1,areaMM2}){
 const n=parallel===''||parallel==null?1:parallel;
 const values=[voltage,lossKW,transformerKVA,ukPercent,lengthM,n,areaMM2];
 if(!values.every(Number.isFinite)||voltage<=0||lossKW<0||transformerKVA<=0||ukPercent<=0||lengthM<0||!Number.isInteger(n)||n<1||areaMM2<=0)throw new RangeError('Invalid three-phase input');
 const rho=({copper:0.0175,aluminum:0.028})[material];
 if(!Number.isFinite(rho))throw new RangeError('Invalid conductor');
 const ur=100*lossKW/transformerKVA;
 if(ur>ukPercent)throw new RangeError('Ur exceeds Uk');
 const ux=Math.sqrt(ukPercent**2-ur**2), rt=ur*voltage**2/(100*transformerKVA), xt=ux*voltage**2/(100*transformerKVA);
 const rl=rho*lengthM/(n*areaMM2)*1000,xl=0.00007*lengthM*1000/n,rk=rt+rl,xk=xt+xl,zk=Math.hypot(rk,xk);
 if(!(xk>0&&zk>0))throw new RangeError('Invalid impedance');
 const ik=1.11*voltage/(Math.sqrt(3)*zk), shock=1.022+0.9688*Math.exp(-3.0301*rk/xk),peak=Math.sqrt(2)*ik*shock;
 if(![ur,ux,rt,xt,rl,xl,rk,xk,zk,ik,shock,peak].every(Number.isFinite))throw new RangeError('Nonfinite result');
 return {ur,ux,rt,xt,rho,rl,xl,rk,xk,zk,ik,shock,peak};
}

 // Direct fault-loop model: R and X must describe the complete loop at the fault.
 export function calculateFaultLoop({faultType,voltage,loopR,loopX}){
 if(!['LL','LN','LPE'].includes(faultType)||![voltage,loopR,loopX].every(Number.isFinite)||voltage<=0||loopR<0||loopX<0||Math.hypot(loopR,loopX)<=0)throw new RangeError('Invalid loop');
 const zk=Math.hypot(loopR,loopX),ik=1.11*voltage/zk;
 // Source workbook peak approximation; not a full IEC 60909 implementation.
 const shock=loopX===0?1.022:1.022+0.9688*Math.exp(-3.0301*loopR/loopX),peak=Math.sqrt(2)*ik*shock;
 if(![ik,peak].every(Number.isFinite))throw new RangeError('Nonfinite result');
 return {rk:loopR,xk:loopX,zk,ik,shock,peak};
 }
 export function calculateFault(input){return !input.faultType||input.faultType==='3P'?calculateShortCircuit(input):calculateFaultLoop(input)}
