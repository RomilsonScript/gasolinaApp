import { View, Text, FlatList, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppStore, Trip, Stop } from '../../store/useAppStore';

export default function TripsScreen() {
  const { trips, stops, activeTripId, endTrip } = useAppStore();

  const activeTrip = trips.find(t => t.id === activeTripId);
  const completedTrips = trips.filter(t => t.status === 'completed').reverse();

  const getTripTotalCost = (trip: Trip) => {
    const tripStops = stops.filter(s => s.tripId === trip.id);
    const stopsTotal = tripStops.reduce((sum, stop) => sum + stop.cost, 0);
    return trip.baseFuelCost + stopsTotal;
  };

  const getTripStopsCount = (tripId: string) => {
    return stops.filter(s => s.tripId === tripId).length;
  };

  const formatDate = (isoString: string) => {
    const date = new Date(isoString);
    return date.toLocaleDateString('pt-BR') + ' ' + date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  };

  const handleEndTrip = () => {
    Alert.alert('Finalizar Viagem', 'Tem certeza que deseja finalizar a viagem atual?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Finalizar', style: 'destructive', onPress: () => endTrip() }
    ]);
  };

  const renderTripCard = (trip: Trip, isActive: boolean = false) => {
    const totalCost = getTripTotalCost(trip);
    const stopsCount = getTripStopsCount(trip.id);
    
    return (
      <View style={[styles.card, isActive && styles.activeCard]} key={trip.id}>
        <View style={styles.cardHeader}>
          <View style={styles.titleRow}>
            <Ionicons name={isActive ? 'navigate' : 'checkmark-circle'} size={20} color={isActive ? '#2563eb' : '#059669'} />
            <Text style={styles.cardTitle}>{trip.destinationName}</Text>
          </View>
          <Text style={styles.cardCost}>R$ {totalCost.toFixed(2)}</Text>
        </View>
        
        <View style={styles.cardBody}>
          <Text style={styles.cardInfo}>Distância: {(trip.distanceMeters / 1000).toFixed(1)} km</Text>
          <Text style={styles.cardInfo}>Paradas registradas: {stopsCount}</Text>
          <Text style={styles.cardDate}>
            {isActive ? 'Iniciada em: ' : 'Finalizada em: '} 
            {formatDate(isActive ? trip.startDate : (trip.endDate || trip.startDate))}
          </Text>
        </View>

        {isActive && (
          <TouchableOpacity style={styles.endTripButton} onPress={handleEndTrip}>
            <Text style={styles.endTripButtonText}>Finalizar Viagem</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={completedTrips}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={() => (
          <View>
            {activeTrip ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Viagem em Andamento</Text>
                {renderTripCard(activeTrip, true)}
              </View>
            ) : null}

            <Text style={styles.sectionTitle}>
              Histórico de Viagens {completedTrips.length > 0 ? `(${completedTrips.length})` : ''}
            </Text>
            
            {completedTrips.length === 0 && (
              <View style={styles.emptyState}>
                <Ionicons name="map-outline" size={48} color="#cbd5e1" />
                <Text style={styles.emptyStateText}>Nenhuma viagem registrada.</Text>
                <Text style={styles.emptyStateSubText}>
                  Suas viagens finalizadas aparecerão aqui com o resumo dos custos.
                </Text>
              </View>
            )}
          </View>
        )}
        renderItem={({ item }) => renderTripCard(item)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  listContent: {
    padding: 20,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 16,
  },
  card: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  activeCard: {
    borderColor: '#bfdbfe',
    borderWidth: 2,
    backgroundColor: '#eff6ff',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 12,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0f172a',
    marginLeft: 8,
  },
  cardCost: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2563eb',
  },
  cardBody: {
    gap: 4,
  },
  cardInfo: {
    fontSize: 14,
    color: '#475569',
  },
  cardDate: {
    fontSize: 12,
    color: '#94a3b8',
    marginTop: 8,
  },
  endTripButton: {
    backgroundColor: '#ef4444',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },
  endTripButtonText: {
    color: '#ffffff',
    fontWeight: 'bold',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  emptyStateText: {
    marginTop: 16,
    fontSize: 16,
    color: '#64748b',
    fontWeight: '500',
  },
  emptyStateSubText: {
    marginTop: 8,
    fontSize: 14,
    color: '#94a3b8',
    textAlign: 'center',
    paddingHorizontal: 32,
  },
});
