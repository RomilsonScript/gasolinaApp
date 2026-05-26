export interface Location {
  latitude: number;
  longitude: number;
  name?: string;
}

export interface RouteInfo {
  distanceMeters: number;
  durationSeconds: number;
  coordinates: { latitude: number; longitude: number }[];
}

const NOMINATIM_BASE_URL = 'https://nominatim.openstreetmap.org';
const OSRM_BASE_URL = 'https://router.project-osrm.org';

export const geocodeAddress = async (address: string): Promise<Location | null> => {
  try {
    const response = await fetch(
      `${NOMINATIM_BASE_URL}/search?q=${encodeURIComponent(address)}&format=json&limit=1`,
      {
        headers: {
          // Nominatim requires a User-Agent
          'User-Agent': 'GasolinaApp/1.0',
        },
      }
    );
    
    if (!response.ok) throw new Error('Falha na busca de endereço');
    
    const data = await response.json();
    
    if (data && data.length > 0) {
      return {
        latitude: parseFloat(data[0].lat),
        longitude: parseFloat(data[0].lon),
        name: data[0].display_name,
      };
    }
    
    return null;
  } catch (error) {
    console.error('Erro no geocoding:', error);
    return null;
  }
};

export const getRoute = async (origin: Location, destination: Location): Promise<RouteInfo | null> => {
  try {
    // OSRM expects coordinates in lon,lat format
    const coordinatesString = `${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}`;
    
    const response = await fetch(
      `${OSRM_BASE_URL}/route/v1/driving/${coordinatesString}?overview=full&geometries=geojson`
    );
    
    if (!response.ok) throw new Error('Falha ao calcular rota');
    
    const data = await response.json();
    
    if (data.code === 'Ok' && data.routes && data.routes.length > 0) {
      const route = data.routes[0];
      
      // Convert GeoJSON coordinates [lon, lat] to { latitude, longitude } for react-native-maps
      const routeCoordinates = route.geometry.coordinates.map((coord: number[]) => ({
        latitude: coord[1],
        longitude: coord[0],
      }));

      return {
        distanceMeters: route.distance,
        durationSeconds: route.duration,
        coordinates: routeCoordinates,
      };
    }
    
    return null;
  } catch (error) {
    console.error('Erro no cálculo de rota:', error);
    return null;
  }
};
