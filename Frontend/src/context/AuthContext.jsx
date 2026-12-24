import React,{createContext,useContext,useEffect,useState} from 'react';
import axios from 'axios';
const http=axios.create({baseURL:import.meta.env.VITE_API_URL||'http://localhost:5000',withCredentials:true});
const AuthContext=createContext(null);
export function AuthProvider({children}){
 const [user,setUser]=useState(null),[loading,setLoading]=useState(true);
 useEffect(()=>{let live=true;http.get('/auth/me').then(r=>{if(live)setUser(r.data.user);}).catch(()=>{if(live)setUser(null);}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[]);
 async function login(email,password,remember){const {data}=await http.post('/auth/login',{email,password,remember});setUser(data.user);}
 async function logout(){await http.post('/auth/logout');setUser(null);}
 return <AuthContext.Provider value={{user,loading,login,logout,isAdmin:user?.role==='admin'}}>{children}</AuthContext.Provider>;
}
export const useAuth=()=>useContext(AuthContext);
