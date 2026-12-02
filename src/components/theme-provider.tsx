'use client';
import {createContext,useContext,useEffect,useState,type CSSProperties} from 'react';
import {Palette,Check} from 'lucide-react';
import presets from '../../public/brand/palette-tokens.json';
import {useLanguage} from '@/lib/i18n';
import {ToolbarMenu} from './toolbar-menu';

const labels=[['电光蓝','Electric Blue'],['极光薄荷','Aurora Mint'],['星云紫','Nebula Purple'],['太阳橙','Solar Orange'],['深空青','Deep Space Teal'],['未来青柠','Future Lime']] as const;
const ThemeContext=createContext({palette:presets[0],setPalette:(_index:number)=>{}});
export const useTheme=()=>useContext(ThemeContext);
export const isReadingPage = (pathname: string) => ['/', '/guide', '/technology', '/docs'].includes(pathname);
export const themeAsset=(name:string,file:string)=>`/brand/${name}/${file}.svg`;

export function ThemeProvider({children}:{children:React.ReactNode}){
  const [index,setIndex]=useState(0);
  const palette=presets[index];
  useEffect(()=>{try{
    const saved=Number(localStorage.getItem('LEOPNT-palette')??0);
    if(Number.isInteger(saved)&&saved>=0&&saved<presets.length)setIndex(saved);
  }catch{}},[]);
  useEffect(()=>{
    const icon=document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if(icon)icon.href=themeAsset(palette.name,'icon-on-dark');
  },[palette]);
  const setPalette=(next:number)=>{if(next<0||next>=presets.length)return;setIndex(next);try{localStorage.setItem('LEOPNT-palette',String(next));}catch{}};
  const style=Object.fromEntries(Object.entries(palette.colors).map(([key,value])=>[`--${key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())}`,value])) as CSSProperties;
  return <ThemeContext.Provider value={{palette,setPalette}}><div className="vi-root" style={style} data-vi-palette={palette.name} data-vi-appearance="dark">{children}</div></ThemeContext.Provider>;
}

export function PalettePicker(){
  const {palette,setPalette}=useTheme();
  const {t}=useLanguage();
  return <ToolbarMenu className="workspace-palette" label={t('选择网站配色','Choose a color palette')} closeOnMouseLeave trigger={<><Palette aria-hidden="true"/><span>{t('配色','Palette')}</span></>}>
    <div className="workspace-palette-options">{presets.map((item,index)=>
      <button key={item.name} type="button" className="orbit-nav-button" aria-label={t(`切换${labels[index][0]}配色`,`Use ${labels[index][1]} palette`)}
        aria-pressed={palette.name===item.name} onClick={()=>setPalette(index)}>
        <i style={{background:`linear-gradient(135deg,${item.colors.primary} 50%,${item.colors.secondary} 50%)`}}/>{t(labels[index][0],labels[index][1])}
        {palette.name===item.name&&<Check/>}
      </button>)}</div>
  </ToolbarMenu>;
}

export function OrbitArtwork({className}:{className:string}){
  const {palette}=useTheme();
  return <img className={`vi-orbit-art ${className}`} src={themeAsset(palette.name,'orbit-flow')} alt="" aria-hidden="true"/>;
}
