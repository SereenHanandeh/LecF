import {useAuth} from '../context/AuthContext';
export default function AdminOnly({children}){return useAuth().isAdmin?children:null;}
