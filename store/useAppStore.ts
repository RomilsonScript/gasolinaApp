import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface Vehicle {
  id: string;
  name: string;
  consumptionKmPerL: number;
}

export interface Stop {
  id: string;
  tripId: string;
  type: 'fuel' | 'food';
  name: string;
  cost: number;
  latitude: number;
  longitude: number;
  date: string;
  rating?: number; // 1-5 para restaurantes/lanches
}

export interface Trip {
  id: string;
  status: 'active' | 'completed';
  startDate: string;
  endDate?: string;
  destinationName: string;
  distanceMeters: number;
  vehicleId: string;
  baseFuelCost: number;
}

interface AppState {
  vehicles: Vehicle[];
  trips: Trip[];
  stops: Stop[];
  activeTripId: string | null;

  addVehicle: (vehicle: Omit<Vehicle, 'id'>) => void;
  removeVehicle: (id: string) => void;
  
  startTrip: (tripData: Omit<Trip, 'id' | 'status' | 'startDate'>) => void;
  endTrip: () => void;
  
  addStop: (stopData: Omit<Stop, 'id' | 'date' | 'tripId'>) => void;
  removeStop: (id: string) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      vehicles: [],
      trips: [],
      stops: [],
      activeTripId: null,

      addVehicle: (vehicleData) => set((state) => ({
        vehicles: [...state.vehicles, { ...vehicleData, id: Date.now().toString() }],
      })),

      removeVehicle: (id) => set((state) => ({
        vehicles: state.vehicles.filter((v) => v.id !== id),
      })),

      startTrip: (tripData) => set((state) => {
        const newTripId = Date.now().toString();
        return {
          activeTripId: newTripId,
          trips: [
            ...state.trips,
            {
              ...tripData,
              id: newTripId,
              status: 'active',
              startDate: new Date().toISOString()
            }
          ]
        };
      }),

      endTrip: () => set((state) => {
        if (!state.activeTripId) return state;
        
        return {
          activeTripId: null,
          trips: state.trips.map(trip => 
            trip.id === state.activeTripId 
              ? { ...trip, status: 'completed', endDate: new Date().toISOString() } 
              : trip
          )
        };
      }),

      addStop: (stopData) => set((state) => {
        if (!state.activeTripId) return state; // Só permite adicionar parada se houver viagem ativa
        
        return {
          stops: [
            ...state.stops,
            {
              ...stopData,
              id: Date.now().toString(),
              tripId: state.activeTripId,
              date: new Date().toISOString()
            }
          ]
        };
      }),

      removeStop: (id) => set((state) => ({
        stops: state.stops.filter((s) => s.id !== id),
      })),
    }),
    {
      name: 'gasolina-app-storage',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
