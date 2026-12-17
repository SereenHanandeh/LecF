
import React from "react";

import {
  BrowserRouter as Router,
  Routes,
  Route,
  useLocation,
} from "react-router-dom";

import Dashboard from "./pages/Dashboard";
import PlanResult from "./components/PlanResult";
import Plans from "./components/Plans.jsx";
import Supervisors from "./components/Supervisors.jsx";
import Settings from "./components/Settings.jsx";
import SupervisorReport from "./components/SupervisorReport.jsx";
import RoomsPage from "./components/RoomsPage.jsx";
import SupervisorStats from "./pages/SupervisorStats.jsx";
import Semesters from "./components/Semesters.jsx";

import "./App.css";

function AppRoutes() {
  const location = useLocation();

  return (
    <Routes>
      <Route
        path="/"
        element={<Dashboard />}
      />

      <Route
        path="/plan-result/:planId"
        element={<PlanResult />}
      />

      <Route
        path="/plans"
        element={<Plans key={location.search} />}
      />

      <Route
        path="/semesters"
        element={<Semesters />}
      />

      <Route
        path="/supervisors"
        element={<Supervisors />}
      />

      <Route
        path="/settings"
        element={<Settings />}
      />

      <Route
        path="/supervisor-report/:supervisorId"
        element={
          <SupervisorReport key={location.search} />
        }
      />

      <Route
        path="/supervisor-stats"
        element={
          <SupervisorStats key={location.search} />
        }
      />

      <Route
        path="/rooms"
        element={<RoomsPage />}
      />
    </Routes>
  );
}

function App() {
  return (
    <Router>
      <AppRoutes />
    </Router>
  );
}

export default App;
