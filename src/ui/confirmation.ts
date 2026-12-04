import {createContext,useContext} from "react";
export type Confirmation={title:string;message:string;accept?:string;danger?:boolean};
export type Confirm=(request:Confirmation)=>Promise<boolean>;
export const ConfirmationContext=createContext<{confirm:Confirm;cancel:()=>void}>({confirm:async()=>false,cancel:()=>{}});
export function useConfirmation(){return useContext(ConfirmationContext);}
