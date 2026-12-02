// Small, display-only cache. Never used by generation, allocation or memory writes.
export function displayScope(c, model='') {
    if (!c || c.chatId == null || c.chatId === '') return '';
    const who=c.groupId!=null&&c.groupId!==''?['group',c.groupId]:['character',c.characters?.[c.characterId]?.avatar??c.characterId];
    const s=c.chatCompletionSettings??{};
    return JSON.stringify([who,c.chatId,c.mainApi??'',s.chat_completion_source??'',s.openai_model??'',s.custom_model??'',model]);
}
export function displayCache(storage, name, validate, max=64) {
    const memory=new Map();
    function read(){try{const x=JSON.parse(storage?.getItem(name)??'[]');return Array.isArray(x)?x.filter(e=>Array.isArray(e)&&typeof e[0]==='string'&&validate(e[1])):[];}catch{return [];}}
    return {
        get(k){if(!k)return null;return memory.get(k)??new Map(read()).get(k)??null;},
        put(k,v){if(!k||!validate(v))return false;memory.delete(k);memory.set(k,v);while(memory.size>max)memory.delete(memory.keys().next().value);try{const all=new Map(read());all.delete(k);all.set(k,v);while(all.size>max)all.delete(all.keys().next().value);storage?.setItem(name,JSON.stringify([...all]));}catch{}return true;},
        remove(k){memory.delete(k);try{const all=new Map(read());all.delete(k);storage?.setItem(name,JSON.stringify([...all]));}catch{}}
    };
}
export const validRecap=v=>!!v&&Number.isSafeInteger(v.saved)&&v.saved>=0&&Number.isSafeInteger(v.posts)&&v.posts>=0;
export const validChronicle=v=>!!v&&Number.isFinite(v.tokens)&&Number.isSafeInteger(v.applied)&&v.applied>0&&typeof v.dry==='boolean'&&[v.nativeHistory,v.nativeTotal].every(n=>n==null||Number.isSafeInteger(n)&&n>0);
export function afterCount(native,savings){return Number.isSafeInteger(native)&&native>0&&Number.isFinite(savings)&&native-savings>=0?native-savings:null;}
