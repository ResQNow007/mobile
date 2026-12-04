import ENDPOINT from '@/src/core/constants/endpoints';
import apiClient from '@/src/core/services/ApiCLient';
import { CreateSimulationRequest, SimulationResponse } from '../models/SimulationModels';

class SimulationApis {
  async create(payload: CreateSimulationRequest): Promise<SimulationResponse> {
    const response = await apiClient.post<SimulationResponse>(ENDPOINT.simulations.base, payload);
    return response.data;
  }

  async get(id: string): Promise<SimulationResponse> {
    const response = await apiClient.get<SimulationResponse>(ENDPOINT.simulations.byId(id));
    return response.data;
  }

  async pause(id: string): Promise<SimulationResponse> {
    const response = await apiClient.post<SimulationResponse>(ENDPOINT.simulations.pause(id));
    return response.data;
  }

  async resume(id: string): Promise<SimulationResponse> {
    const response = await apiClient.post<SimulationResponse>(ENDPOINT.simulations.resume(id));
    return response.data;
  }

  async stop(id: string): Promise<SimulationResponse> {
    const response = await apiClient.post<SimulationResponse>(ENDPOINT.simulations.stop(id));
    return response.data;
  }
}

export default new SimulationApis();
