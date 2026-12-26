window.crvCategoriasCatalogo = {
  rotulos: {
  bebidas: "Bebidas",
  bebidas_alcoolicas: "Bebidas alcoólicas",
  refrigerantes: "Refrigerantes",
  alimentos: "Alimentos",
  lanches: "Lanches",
  salgados: "Salgados",
  doces: "Doces",
  bolos: "Bolos",
  paes: "Pães",
  frios: "Frios",
  laticinios: "Laticínios",
  pratos: "Pratos",
  porcoes: "Porções",
  petiscos: "Petiscos",
  sobremesas: "Sobremesas",
  cafes: "Cafés",
  bebidas_quentes: "Bebidas quentes",
  higiene: "Higiene",
  limpeza: "Limpeza",
  congelados: "Congelados",
  mercearia: "Mercearia",
  tabacaria: "Tabacaria",
  utilidades: "Utilidades",
  combos: "Combos",
  servicos: "Serviços",
  jogos_lazer: "Jogos e lazer",
  locacoes: "Locações",
  taxas: "Taxas",
  multas: "Multas",
  alugueis: "Aluguéis",
  produtos: "Produtos",
  pacotes: "Pacotes",
  mensalidades: "Mensalidades",
  outros: "Outros",
  "": "—",
  null: "—"
},
  porSegmento: {
  comercio_geral: ["bebidas", "bebidas_alcoolicas", "refrigerantes", "alimentos", "produtos", "servicos", "combos", "outros"],

  padaria: ["paes", "salgados", "doces", "bolos", "bebidas", "refrigerantes", "frios", "laticinios", "alimentos", "combos", "outros"],

  padaria_confeitaria: ["paes", "salgados", "doces", "bolos", "bebidas", "refrigerantes", "frios", "laticinios", "alimentos", "combos", "outros"],

  restaurante: ["pratos", "porcoes", "sobremesas", "bebidas", "bebidas_alcoolicas", "refrigerantes", "alimentos", "combos", "outros"],

  bar_adega: ["bebidas_alcoolicas", "bebidas", "refrigerantes", "alimentos", "petiscos", "combos", "outros"],

  lanchonete: ["lanches", "salgados", "porcoes", "bebidas", "refrigerantes", "sobremesas", "alimentos", "combos", "outros"],

  lanchonete_cafeteria: ["cafes", "bebidas_quentes", "lanches", "salgados", "doces", "bolos", "porcoes", "bebidas", "refrigerantes", "sobremesas", "alimentos", "combos", "outros"],

  cafeteria_doceria: ["cafes", "bebidas_quentes", "bebidas", "doces", "bolos", "salgados", "alimentos", "combos", "outros"],

  mercado_mercearia: ["bebidas", "bebidas_alcoolicas", "refrigerantes", "alimentos", "higiene", "limpeza", "congelados", "frios", "mercearia", "combos", "outros"],

  mercado_conveniencia: ["bebidas", "bebidas_alcoolicas", "refrigerantes", "alimentos", "higiene", "limpeza", "congelados", "laticinios", "mercearia", "salgados", "doces", "utilidades", "combos", "outros"],

  loja_conveniencia: ["bebidas", "bebidas_alcoolicas", "refrigerantes", "alimentos", "salgados", "doces", "tabacaria", "utilidades", "combos", "outros"],

  conveniencia: ["bebidas", "bebidas_alcoolicas", "refrigerantes", "alimentos", "salgados", "doces", "tabacaria", "utilidades", "combos", "outros"],

  arena_esportiva: ["bebidas", "bebidas_alcoolicas", "refrigerantes", "alimentos", "lanches", "salgados", "combos", "outros"],

  arena_beach: ["bebidas", "bebidas_alcoolicas", "refrigerantes", "alimentos", "lanches", "salgados", "combos", "outros"],

  quadras_esportivas: ["bebidas", "bebidas_alcoolicas", "refrigerantes", "alimentos", "lanches", "salgados", "combos", "outros"],

  arena_quadras: ["bebidas", "bebidas_alcoolicas", "refrigerantes", "alimentos", "lanches", "salgados", "combos", "outros"],

  servicos: ["servicos", "pacotes", "mensalidades", "produtos", "outros"],

  servicos_gerais: ["servicos", "pacotes", "produtos", "outros"],

  servicos_agendados: ["servicos", "pacotes", "mensalidades", "produtos", "outros"],

  assistencia_tecnica: ["servicos", "produtos", "outros"]
}
};

// Classificação atual para consultas. Nunca altera o registro comercial.
window.crvTrilha = (() => {
  const {rotulos,porSegmento}=window.crvCategoriasCatalogo;
  const nome=c=>Object.hasOwn(rotulos,c)?rotulos[c]:c;
  function resolver(dados,segmento) {
    const indice=new Map(dados.map(d=>[d.tipo+"|"+d.chave,d]));
    const base=porSegmento[segmento]||porSegmento.comercio_geral;
    return (chave,tipo="produto")=>{
      if(!chave) return "";
      const linha=indice.get(tipo+"|"+chave);
      const rotulo=linha?.rotulo||nome(chave);
      let pai=linha?.pai;
      if(!pai && linha?.grupo==null && tipo==="produto" && (base.includes(chave)||!linha)){
        const normal=String(chave).toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").replace(/ /g,"_");
        if(["bebidas_alcoolicas","refrigerantes","cafes","bebidas_quentes"].includes(normal)) pai="bebidas";
        if(["lanches","salgados","salgadinhos","salgadinho","petiscos","porcoes","doces","bolos","paes","pratos","sobremesas","frios","laticinios","congelados"].includes(normal)) pai="alimentos";
        if(!base.includes(pai)) pai=null;
      }
      const titulo=pai?(indice.get(tipo+"|"+pai)?.rotulo||nome(pai)):linha?.grupo;
      return titulo?titulo+" › "+rotulo:rotulo;
    };
  }
  async function carregar(empresa){
    const segmento=window.CRV_CONFIG?.segmento||window.CRV_CONFIG?.empresa?.tipo_negocio;
    try {
      const {data,error}=await window.sb.from("crv_catalogo_exibicao").select("tipo,chave,rotulo,grupo,pai").eq("empresa_id",empresa);
      if(!error && data) return resolver(data,segmento);
    } catch {}
    return resolver([],segmento);
  }
  async function porProduto(empresa,ids) {
    const mapa=new Map();
    const chaves=[...new Set(ids.filter(Boolean))];
    if(!chaves.length)return mapa;
    const trilha=await carregar(empresa);
    try {
      for(let i=0;i<chaves.length;i+=100){
        const {data,error}=await window.sb.from("produtos").select("id,categoria,tipo_item").eq("empresa_id",empresa).in("id",chaves.slice(i,i+100));
        if(error)break;
        for(const p of data) mapa.set(p.id,trilha(p.categoria,p.tipo_item||"produto"));
      }
    } catch {}
    return mapa;
  }
  return {resolver,carregar,porProduto};
})();
