import { useCallback, useEffect, useRef, useState } from 'react';
import SimulationApis from '../apis/SimulationApis';
import { CreateSimulationRequest, SimulationResponse } from '../models/SimulationModels';

/** Le serveur fait avancer la simulation toutes les secondes : on se cale sur ce rythme. */
const POLL_INTERVAL_MS = 1000;

const errorMessage = (err: any, fallback: string) => err?.message || fallback;

/**
 * Gère une simulation : création, suivi en temps réel (polling tant qu'elle tourne),
 * pause, reprise et arrêt.
 */
export const useSimulation = () => {
  const [simulation, setSimulation] = useState<SimulationResponse | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isActing, setIsActing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const refresh = useCallback(async (id: string) => {
    if (inFlight.current) return; // évite d'empiler les requêtes si le réseau est lent
    inFlight.current = true;
    try {
      setSimulation(await SimulationApis.get(id));
      setError(null);
    } catch (err: any) {
      setError(errorMessage(err, 'Impossible de récupérer la simulation.'));
    } finally {
      inFlight.current = false;
    }
  }, []);

  // Suivi en temps réel uniquement pendant que la simulation tourne
  const simulationId = simulation?.id;
  const isRunning = simulation?.status === 'RUNNING';
  useEffect(() => {
    if (!simulationId || !isRunning) return;
    const timer = setInterval(() => refresh(simulationId), POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [simulationId, isRunning, refresh]);

  const start = useCallback(async (request: CreateSimulationRequest) => {
    setIsStarting(true);
    setError(null);
    try {
      const created = await SimulationApis.create(request);
      setSimulation(created);
      return created;
    } catch (err: any) {
      setError(errorMessage(err, 'Impossible de lancer la simulation.'));
      return null;
    } finally {
      setIsStarting(false);
    }
  }, []);

  const runAction = useCallback(
    async (action: (id: string) => Promise<SimulationResponse>, fallback: string) => {
      if (!simulationId) return;
      setIsActing(true);
      try {
        setSimulation(await action(simulationId));
        setError(null);
      } catch (err: any) {
        setError(errorMessage(err, fallback));
      } finally {
        setIsActing(false);
      }
    },
    [simulationId]
  );

  const pause = useCallback(
    () => runAction((id) => SimulationApis.pause(id), 'Impossible de mettre en pause.'),
    [runAction]
  );
  const resume = useCallback(
    () => runAction((id) => SimulationApis.resume(id), 'Impossible de reprendre.'),
    [runAction]
  );
  const stop = useCallback(
    () => runAction((id) => SimulationApis.stop(id), "Impossible d'arrêter la simulation."),
    [runAction]
  );

  const reset = useCallback(() => {
    setSimulation(null);
    setError(null);
  }, []);

  return {
    simulation,
    isStarting,
    isActing,
    error,
    clearError: () => setError(null),
    start,
    pause,
    resume,
    stop,
    reset,
  };
};

export default useSimulation;
