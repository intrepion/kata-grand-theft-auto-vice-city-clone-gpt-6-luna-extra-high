// Compile-only contract for the Three.js v0.187.0 modules used by Neon Run.
declare module 'three' {
 export class Vector3 { constructor(x?:number,y?:number,z?:number); x:number;y:number;z:number;set(x:number,y:number,z:number):this;setScalar(value:number):this;copy(other:Vector3):this;normalize():this;clone():Vector3;addScaledVector(other:Vector3,scale:number):this;negate():this;lerp(other:Vector3,alpha:number):this; }
 class Euler {x:number;y:number;z:number;set(x:number,y:number,z:number):this}
 export class Object3D {name:string;children:Object3D[];position:Vector3;rotation:Euler;scale:Vector3;visible:boolean;castShadow:boolean;receiveShadow:boolean;readonly isMesh?:boolean;quaternion:{setFromUnitVectors(from:Vector3,to:Vector3):unknown};userData:{baseX?:number;phase?:number;parked?:boolean;limbs?:{head:Group;leftArm:Group;rightArm:Group;legs:Group[]};sirens?:Mesh<MeshStandardMaterial>[]};add(...objects:Object3D[]):this;remove(...objects:Object3D[]):this;traverse(callback:(value:Object3D)=>void):void; }
 export class Group extends Object3D {}
 export class Color { constructor(value:string|number); }
 export class FogExp2 { constructor(color:string,density:number); }
 export class Scene extends Object3D {background:Color|null;fog:FogExp2|null;}
 export class PerspectiveCamera extends Object3D {constructor(fov:number,aspect:number,near:number,far:number);aspect:number;lookAt(target:Vector3):void;updateProjectionMatrix():void;}
 export class HemisphereLight extends Object3D {constructor(sky:string,ground:string,intensity:number);}
 export class DirectionalLight extends Object3D {constructor(color:string,intensity:number);target:Object3D;shadow:{mapSize:{set(x:number,y:number):unknown};camera:{left:number;right:number;top:number;bottom:number;near:number;far:number};bias:number};}
 export class PointLight extends Object3D {constructor(color:string,intensity:number,distance:number,decay?:number);}
 export class Timer {connect(document:Document):void;update(timestamp?:number):this;getDelta():number;}
 export interface MaterialOptions {color?:string|number|Color|MeshBasicMaterial|MeshStandardMaterial;roughness?:number;metalness?:number;transparent?:boolean;opacity?:number;side?:number;depthWrite?:boolean;map?:CanvasTexture;toneMapped?:boolean;emissive?:string;emissiveIntensity?:number;}
 export class MeshStandardMaterial {color:Color;constructor(options:MaterialOptions); readonly isMaterial:true;emissiveIntensity:number;}
 export class MeshBasicMaterial {constructor(options:MaterialOptions); readonly isMaterial:true;}
 class BufferGeometry {readonly isBufferGeometry:true}
 export class Mesh<M extends MeshBasicMaterial | MeshStandardMaterial> extends Object3D {constructor(geometry:BufferGeometry,material:M);material:M}
 export class BoxGeometry extends BufferGeometry {constructor(width:number,height:number,depth:number)}
 export class PlaneGeometry extends BufferGeometry {constructor(width:number,height:number)}
 export class CylinderGeometry extends BufferGeometry {constructor(top:number,bottom:number,height:number,radial:number,vertical?:number,open?:boolean)}
 export class ConeGeometry extends BufferGeometry {constructor(radius:number,height:number,segments:number)}
 export class SphereGeometry extends BufferGeometry {constructor(radius:number,width:number,height:number,phiStart?:number,phiLength?:number,thetaStart?:number,thetaLength?:number)}
 export class TorusGeometry extends BufferGeometry {constructor(radius:number,tube:number,radial:number,tubular:number)}
 export class OctahedronGeometry extends BufferGeometry {constructor(radius:number,detail:number)}
 export class CanvasTexture {constructor(canvas:HTMLCanvasElement);colorSpace:string;anisotropy:number;}
 export class WebGLRenderer {constructor(options:{canvas:HTMLCanvasElement;antialias:boolean;powerPreference:WebGLPowerPreference});shadowMap:{enabled:boolean;type:number};outputColorSpace:string;toneMapping:number;toneMappingExposure:number;setPixelRatio(ratio:number):void;setSize(width:number,height:number,updateStyle?:boolean):void;render(scene:Scene,camera:PerspectiveCamera):void; }
 export const DoubleSide:number;
 export const PCFShadowMap:number;
 export const ACESFilmicToneMapping:number;
 export const SRGBColorSpace:string;
 export const MathUtils:{clamp(value:number,min:number,max:number):number;lerp(a:number,b:number,t:number):number;euclideanModulo(value:number,modulus:number):number};
}
