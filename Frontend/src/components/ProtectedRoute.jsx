import React from 'react';
import {Navigate,Outlet} from 'react-router-dom';
import {useAuth} from '../context/AuthContext';
export default function ProtectedRoute({admin=false}){const {user,loading,isAdmin}=useAuth();if(loading)return <p role="status">جاري التحقق من تسجيل الدخول...</p>;if(!user)return <Navigate to="/login" replace/>;if(admin&&!isAdmin)return <Navigate to="/plans" replace/>;return <Outlet/>;}
