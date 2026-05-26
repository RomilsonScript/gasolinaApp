import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { 
  View, Text, TextInput, TouchableOpacity, StyleSheet, 
  ActivityIndicator, Alert, Keyboard, Modal, Platform 
} from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_DEFAULT } from 'react-native-maps';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';

import { geocodeAddress, getRoute, Location as AppLocation, RouteInfo } from '../../services/mapService';
import { useAppStore } from '../../store/useAppStore';

export default function MapScreen() {
  const mapRef = useRef<MapView>(null);
  const bottomSheetRef = useRef<BottomSheet>(null);
  
  const { 
    vehicles, trips, stops, activeTripId, 
    startTrip, addStop 
  } = useAppStore();

  const activeTrip = trips.find(t => t.id === activeTripId);

  // Map State
  const [currentLocation, setCurrentLocation] = useState<AppLocation | null>(null);
  const [destinationStr, setDestinationStr] = useState('');
  const [destination, setDestination] = useState<AppLocation | null>(null);
  const [routeInfo, setRouteInfo] = useState<RouteInfo | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Calc State
  const [fuelPrice, setFuelPrice] = useState('');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');

  // Add Stop Modal State
  const [isStopModalVisible, setIsStopModalVisible] = useState(false);
  const [stopType, setStopType] = useState<'fuel' | 'food'>('fuel');
  const [stopName, setStopName] = useState('');
  const [stopCost, setStopCost] = useState('');
  const [stopRating, setStopRating] = useState(0);
  const [isGettingStopLocation, setIsGettingStopLocation] = useState(false);

  // BottomSheet snap points
  const snapPoints = useMemo(() => ['15%', '45%', '80%'], []);

  useEffect(() => {
    if (vehicles.length > 0 && !selectedVehicleId) {
      setSelectedVehicleId(vehicles[0].id);
    }
  }, [vehicles]);

  useEffect(() => {
    (async () => {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permissão Negada', 'Não podemos exibir sua localização atual.');
        return;
      }

      let location = await Location.getCurrentPositionAsync({});
      const current = {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      };
      
      setCurrentLocation(current);
      
      if (mapRef.current && !activeTrip) {
        mapRef.current.animateToRegion({
          ...current,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        });
      }
    })();
  }, []);

  const handleSearchAndRoute = async () => {
    if (!destinationStr.trim()) {
      Alert.alert('Erro', 'Digite um destino.');
      return;
    }
    if (!currentLocation) {
      Alert.alert('Erro', 'Localização atual não disponível.');
      return;
    }

    Keyboard.dismiss();
    setIsLoading(true);
    setRouteInfo(null);
    setDestination(null);
    
    // Snap sheet to middle so user sees map
    bottomSheetRef.current?.snapToIndex(1);

    try {
      const destLocation = await geocodeAddress(destinationStr);
      if (!destLocation) {
        Alert.alert('Erro', 'Destino não encontrado.');
        setIsLoading(false);
        return;
      }
      setDestination(destLocation);

      const route = await getRoute(currentLocation, destLocation);
      if (!route) {
        Alert.alert('Erro', 'Não foi possível traçar uma rota.');
        setIsLoading(false);
        return;
      }
      setRouteInfo(route);

      if (mapRef.current) {
        mapRef.current.fitToCoordinates(
          [currentLocation, destLocation],
          { edgePadding: { top: 50, right: 50, bottom: 250, left: 50 }, animated: true }
        );
      }
    } catch (err) {
      Alert.alert('Erro', 'Ocorreu um erro inesperado.');
    } finally {
      setIsLoading(false);
    }
  };

  const selectedVehicle = vehicles.find(v => v.id === selectedVehicleId);
  const parsedPrice = parseFloat(fuelPrice.replace(',', '.'));
  
  const canCalculate = routeInfo && selectedVehicle && !isNaN(parsedPrice) && parsedPrice > 0;
  
  let oneWayCost = 0;
  let roundTripCost = 0;

  if (canCalculate && routeInfo && selectedVehicle) {
    const distanceKm = routeInfo.distanceMeters / 1000;
    const litersNeeded = distanceKm / selectedVehicle.consumptionKmPerL;
    oneWayCost = litersNeeded * parsedPrice;
    roundTripCost = oneWayCost * 2;
  }

  const handleStartTrip = () => {
    if (!routeInfo || !canCalculate || !destination) return;
    
    startTrip({
      destinationName: destination.name || destinationStr,
      distanceMeters: routeInfo.distanceMeters,
      vehicleId: selectedVehicleId,
      baseFuelCost: roundTripCost, // Let's store round trip as base estimate
    });

    bottomSheetRef.current?.snapToIndex(1);
    setDestinationStr('');
    setRouteInfo(null);
    setDestination(null);
  };

  const handleAddStop = async () => {
    if (!stopName.trim() || !stopCost.trim()) {
      Alert.alert('Erro', 'Preencha o nome e o custo.');
      return;
    }

    const costValue = parseFloat(stopCost.replace(',', '.'));
    if (isNaN(costValue) || costValue < 0) {
      Alert.alert('Erro', 'Custo inválido.');
      return;
    }

    setIsGettingStopLocation(true);
    try {
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      addStop({
        type: stopType,
        name: stopName.trim(),
        cost: costValue,
        rating: stopType === 'food' ? stopRating : undefined,
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      });

      Alert.alert('Sucesso', 'Parada registrada na viagem!');
      setIsStopModalVisible(false);
      
      // Reset stop form
      setStopName('');
      setStopCost('');
      setStopRating(0);
      setStopType('fuel');
      
    } catch (err) {
      Alert.alert('Erro', 'Não foi possível obter sua localização para salvar a parada.');
    } finally {
      setIsGettingStopLocation(false);
    }
  };

  const getTripTotalCost = () => {
    if (!activeTrip) return 0;
    const tripStops = stops.filter(s => s.tripId === activeTrip.id);
    const stopsTotal = tripStops.reduce((sum, stop) => sum + stop.cost, 0);
    return activeTrip.baseFuelCost + stopsTotal;
  };

  return (
    <View style={styles.container}>
      <MapView 
        ref={mapRef}
        style={styles.map} 
        provider={PROVIDER_DEFAULT}
        showsUserLocation={true}
      >
        {currentLocation && (
          <Marker coordinate={currentLocation} title="Você está aqui" />
        )}
        {destination && (
          <Marker coordinate={destination} title="Destino" pinColor="blue" />
        )}
        {routeInfo && (
          <Polyline 
            coordinates={routeInfo.coordinates}
            strokeColor="#2563eb"
            strokeWidth={4}
          />
        )}
      </MapView>

      <BottomSheet
        ref={bottomSheetRef}
        index={1}
        snapPoints={snapPoints}
        enablePanDownToClose={false}
        backgroundStyle={styles.bottomSheetBackground}
      >
        <BottomSheetScrollView contentContainerStyle={styles.panelContent}>
          {activeTrip ? (
            // ACTIVE TRIP VIEW
            <View style={styles.activeTripContainer}>
              <View style={styles.activeTripHeader}>
                <Ionicons name="navigate" size={24} color="#2563eb" />
                <Text style={styles.activeTripTitle}>Viagem para {activeTrip.destinationName}</Text>
              </View>

              <View style={styles.statsRow}>
                <View style={styles.statBox}>
                  <Text style={styles.statLabel}>Total Gasto</Text>
                  <Text style={styles.statValue}>R$ {getTripTotalCost().toFixed(2)}</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statLabel}>Paradas</Text>
                  <Text style={styles.statValue}>{stops.filter(s => s.tripId === activeTrip.id).length}</Text>
                </View>
              </View>

              <TouchableOpacity 
                style={styles.primaryButton}
                onPress={() => setIsStopModalVisible(true)}
              >
                <Ionicons name="add-circle-outline" size={20} color="#fff" />
                <Text style={styles.primaryButtonText}>Registrar Parada (Posto/Lanche)</Text>
              </TouchableOpacity>
              
              <Text style={styles.tipText}>Vá para a aba Viagens para finalizar esta viagem.</Text>
            </View>
          ) : (
            // NORMAL SEARCH VIEW
            <View>
              <View style={styles.searchContainer}>
                <TextInput
                  style={styles.searchInput}
                  placeholder="Para onde vamos?"
                  value={destinationStr}
                  onChangeText={setDestinationStr}
                  onSubmitEditing={handleSearchAndRoute}
                />
                <TouchableOpacity style={styles.searchButton} onPress={handleSearchAndRoute}>
                  {isLoading ? <ActivityIndicator color="#fff" /> : <Ionicons name="search" size={20} color="#fff" />}
                </TouchableOpacity>
              </View>

              {vehicles.length === 0 ? (
                <View style={styles.alertBox}>
                  <Ionicons name="alert-circle-outline" size={20} color="#ca8a04" />
                  <Text style={styles.alertText}>Cadastre um veículo na aba Veículos para calcular.</Text>
                </View>
              ) : (
                <View style={styles.formContainer}>
                  <View style={styles.row}>
                    <View style={styles.inputGroup}>
                      <Text style={styles.label}>Preço do Combustível (R$)</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="Ex: 5.89"
                        keyboardType="decimal-pad"
                        value={fuelPrice}
                        onChangeText={setFuelPrice}
                      />
                    </View>
                    
                    <View style={styles.inputGroup}>
                      <Text style={styles.label}>Veículo</Text>
                      <BottomSheetScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.vehiclePicker}>
                        {vehicles.map(v => (
                          <TouchableOpacity
                            key={v.id}
                            style={[
                              styles.vehicleOption,
                              selectedVehicleId === v.id && styles.vehicleOptionSelected
                            ]}
                            onPress={() => setSelectedVehicleId(v.id)}
                          >
                            <Text style={[
                              styles.vehicleOptionText,
                              selectedVehicleId === v.id && styles.vehicleOptionTextSelected
                            ]}>
                              {v.name}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </BottomSheetScrollView>
                    </View>
                  </View>
                </View>
              )}

              {canCalculate && routeInfo && (
                <View style={styles.resultsContainer}>
                  <View style={styles.statsRow}>
                    <View style={styles.statBox}>
                      <Text style={styles.statLabel}>Distância</Text>
                      <Text style={styles.statValue}>{(routeInfo.distanceMeters / 1000).toFixed(1)} km</Text>
                    </View>
                    <View style={[styles.statBox, styles.statBoxHighlight]}>
                      <Text style={[styles.statLabel, styles.statLabelHighlight]}>Custo (Ida e Volta)</Text>
                      <Text style={[styles.statValue, styles.statValueHighlight]}>R$ {roundTripCost.toFixed(2)}</Text>
                    </View>
                  </View>

                  <TouchableOpacity style={styles.primaryButton} onPress={handleStartTrip}>
                    <Text style={styles.primaryButtonText}>Iniciar Viagem</Text>
                    <Ionicons name="arrow-forward" size={20} color="#fff" />
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
        </BottomSheetScrollView>
      </BottomSheet>

      {/* MODAL DE PARADA */}
      <Modal
        visible={isStopModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setIsStopModalVisible(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Nova Parada</Text>
            <TouchableOpacity onPress={() => setIsStopModalVisible(false)}>
              <Ionicons name="close" size={28} color="#0f172a" />
            </TouchableOpacity>
          </View>

          <View style={styles.stopTypeSelector}>
            <TouchableOpacity 
              style={[styles.stopTypeBtn, stopType === 'fuel' && styles.stopTypeBtnActive]}
              onPress={() => setStopType('fuel')}
            >
              <Ionicons name="water-outline" size={24} color={stopType === 'fuel' ? '#fff' : '#475569'} />
              <Text style={[styles.stopTypeBtnText, stopType === 'fuel' && styles.stopTypeBtnTextActive]}>Posto</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={[styles.stopTypeBtn, stopType === 'food' && styles.stopTypeBtnActiveFood]}
              onPress={() => setStopType('food')}
            >
              <Ionicons name="restaurant-outline" size={24} color={stopType === 'food' ? '#fff' : '#475569'} />
              <Text style={[styles.stopTypeBtnText, stopType === 'food' && styles.stopTypeBtnTextActive]}>Lanche</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.modalInputGroup}>
            <Text style={styles.label}>Local ({stopType === 'fuel' ? 'Nome do Posto' : 'Nome do Restaurante'})</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex: Graal"
              value={stopName}
              onChangeText={setStopName}
            />
          </View>

          <View style={styles.modalInputGroup}>
            <Text style={styles.label}>Valor Gasto (R$)</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex: 50.00"
              keyboardType="decimal-pad"
              value={stopCost}
              onChangeText={setStopCost}
            />
          </View>

          {stopType === 'food' && (
            <View style={styles.modalInputGroup}>
              <Text style={styles.label}>Avaliação</Text>
              <View style={styles.starsContainer}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <TouchableOpacity key={star} onPress={() => setStopRating(star)}>
                    <Ionicons 
                      name={star <= stopRating ? "star" : "star-outline"} 
                      size={40} 
                      color="#eab308" 
                    />
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          <TouchableOpacity 
            style={styles.saveStopButton} 
            onPress={handleAddStop}
            disabled={isGettingStopLocation}
          >
            {isGettingStopLocation ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.saveStopButtonText}>Salvar Parada com GPS</Text>
            )}
          </TouchableOpacity>
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  map: {
    ...StyleSheet.absoluteFillObject,
  },
  bottomSheetBackground: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
  },
  panelContent: {
    padding: 20,
    paddingBottom: 40,
  },
  searchContainer: {
    flexDirection: 'row',
    marginBottom: 20,
    gap: 12,
  },
  searchInput: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: '#0f172a',
  },
  searchButton: {
    backgroundColor: '#2563eb',
    justifyContent: 'center',
    alignItems: 'center',
    width: 52,
    borderRadius: 12,
  },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef9c3',
    padding: 16,
    borderRadius: 12,
    gap: 12,
  },
  alertText: {
    color: '#854d0e',
    fontWeight: '500',
    flex: 1,
  },
  formContainer: {
    marginBottom: 20,
  },
  row: {
    gap: 16,
  },
  inputGroup: {
    marginBottom: 8,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: '#0f172a',
  },
  vehiclePicker: {
    flexDirection: 'row',
  },
  vehicleOption: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  vehicleOptionSelected: {
    backgroundColor: '#eff6ff',
    borderColor: '#3b82f6',
  },
  vehicleOptionText: {
    color: '#475569',
    fontWeight: '500',
  },
  vehicleOptionTextSelected: {
    color: '#2563eb',
    fontWeight: 'bold',
  },
  resultsContainer: {
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#ffffff',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  statLabel: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 4,
  },
  statValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  statBoxHighlight: {
    backgroundColor: '#2563eb',
    borderColor: '#2563eb',
  },
  statLabelHighlight: {
    color: '#bfdbfe',
  },
  statValueHighlight: {
    color: '#ffffff',
  },
  primaryButton: {
    backgroundColor: '#2563eb',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    gap: 8,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  activeTripContainer: {
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  activeTripHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  activeTripTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    flex: 1,
  },
  tipText: {
    textAlign: 'center',
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 12,
  },
  // Modal Styles
  modalContainer: {
    flex: 1,
    backgroundColor: '#ffffff',
    padding: 24,
    ...Platform.select({
      android: { paddingTop: 40 }
    })
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  stopTypeSelector: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  stopTypeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    gap: 8,
  },
  stopTypeBtnActive: {
    backgroundColor: '#2563eb',
  },
  stopTypeBtnActiveFood: {
    backgroundColor: '#f59e0b',
  },
  stopTypeBtnText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#475569',
  },
  stopTypeBtnTextActive: {
    color: '#ffffff',
  },
  modalInputGroup: {
    marginBottom: 20,
  },
  starsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginTop: 8,
  },
  saveStopButton: {
    backgroundColor: '#059669',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 'auto',
    marginBottom: 20,
  },
  saveStopButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
