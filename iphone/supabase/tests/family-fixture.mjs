// Family Bridge helpers for database tests: a member invites a relative from
// one accepted introduction, and the relative joins through the service path.
import {randomUUID} from 'node:crypto';
import {addUser,asMember,asService} from './harness.mjs';

const value=async(db,sql,args=[])=>(await db.query('select '+sql+' value',args)).rows[0].value;

export async function familyCall(db,u,action,payload={}){
 const result=await asMember(db,u.id,u.sessionId,()=>value(db,'public.marriage_family($1,$2)',[action,payload]));
 if(result?.error)throw Error(result.error);
 return result;
}
/** A sign-in the way the family-join service creates it: internal alias, guardian flag. */
export async function familyUser(db){
 const id=randomUUID(),u={id,sessionId:randomUUID(),email:id.replaceAll('-','')+'@guardian.nisfayn.invalid'};
 await addUser(db,u);
 await db.query('update auth.users set raw_app_meta_data=$2 where id=$1',[u.id,{guardian_account:true}]);
 return u;
}
export function inviteFamily(db,member,connectionId,relationship='father',extra={}){
 return familyCall(db,member,'invite',{connectionId,relationship,...extra});
}
export async function joinFamily(db,token,name='أحد الأهل'){
 const g=await familyUser(db);
 const joined=await asService(db,()=>value(db,'public.family_join($1,$2,$3)',[g.id,token,name]));
 return {...g,roomId:joined.roomId,joined};
}
/** Both members invite someone; the first member's relative joins. */
export async function openFamilyRoom(db,a,b,connectionId,name='أحد الأهل'){
 const invite=await inviteFamily(db,a,connectionId);
 const g=await joinFamily(db,invite.token,name);
 await inviteFamily(db,b,connectionId,'mother');
 return {g,roomId:g.roomId};
}
