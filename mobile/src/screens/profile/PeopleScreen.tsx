import { NestedChrome } from '../../components/NestedChrome'
import { useMemo, useState } from 'react'
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { Ionicons } from '@expo/vector-icons'
import { Avatar } from '../../components/Avatar'
import { Pill } from '../../components/Badge'
import { SearchField } from '../../components/SearchField'
import { SurfaceCard } from '../../components/SurfaceCard'
import { StatCard } from '../../components/StatCard'
import { SegmentedControl } from '../../components/SegmentedControl'
import { IconButton } from '../../components/IconButton'
import { EmptyState, ErrorState, LoadingState } from '../../components/States'
import { spacing, typography, type AppColors } from '../../constants/theme'
import { useColors } from '../../theme/useColors'
import { useResponsive } from '../../theme/useResponsive'
import { adminApi, type TeamMember } from '../../api/admin'
import { isApiError } from '../../api/client'
import { useAuthStore } from '../../store/authStore'
import { canInviteUsers, capabilitiesForUser, roleLabelFor } from '../../utils/roles'
import { formatTrackedSeconds } from '../../utils/time'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../navigation/types'

type Props = NativeStackScreenProps<ProfileStackParamList, 'People'>

type Sort = 'name' | 'open' | 'overdue'

const SORTS: { key: Sort; label: string }[] = [
  { key: 'name', label: 'A–Z' },
  { key: 'open', label: 'Most open' },
  { key: 'overdue', label: 'Most overdue' },
]

export function PeopleScreen({ navigation }: Props) {
  const colors = useColors()
  const { listContent } = useResponsive()
  const styles = useMemo(() => createStyles(colors), [colors])

  const user = useAuthStore((s) => s.user)
  const tenant = useAuthStore((s) => s.tenant)
  const caps = capabilitiesForUser(user)
  const customRoles = tenant?.customRoles || []
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<Sort>('name')

  const summary = useQuery({
    queryKey: ['admin-team-summary'],
    queryFn: adminApi.teamSummary,
    enabled: caps.people,
  })
  const directory = useQuery({
    queryKey: ['admin-users'],
    queryFn: adminApi.users,
    enabled: !caps.people,
  })

  const members: TeamMember[] = caps.people
    ? summary.data?.members || []
    : (directory.data || []).map((u) => ({
        user: u,
        open: 0,
        overdue: 0,
        done: 0,
        timeSpent: 0,
      }))

  const filtered = members
    .filter((m) => {
      const q = search.trim().toLowerCase()
      if (!q) return true
      return [m.user.name, m.user.email, m.user.role, roleLabelFor(m.user.role, customRoles), m.user.title]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    })
    .sort((a, b) => {
      if (sort === 'open') return b.open - a.open
      if (sort === 'overdue') return b.overdue - a.overdue
      return a.user.name.localeCompare(b.user.name)
    })

  // The platform caps admin seats per workspace; invites have to respect it.
  const adminLimit = tenant?.adminLimit ?? 3
  const adminsUsed = members.filter(
    (m) => m.user.isActive !== false && ['admin', 'owner'].includes(m.user.role),
  ).length
  const openWork = members.reduce((sum, m) => sum + (m.open || 0), 0)
  const canInvite = canInviteUsers(user, tenant)

  const isLoading = caps.people ? summary.isLoading : directory.isLoading
  const isError = caps.people ? summary.isError : directory.isError
  const error = caps.people ? summary.error : directory.error
  const refetch = caps.people ? summary.refetch : directory.refetch
  const isRefetching = caps.people ? summary.isRefetching : directory.isRefetching

  const chromeProps = {
    title: "People",
    subtitle: "Teammates in this company",
    subtitleIcon: 'people-outline' as const,
    right: canInvite ? (
      <IconButton
        icon="person-add-outline"
        label="Invite person"
        tone="ghost"
        onPress={() => navigation.navigate('InvitePerson')}
      />
    ) : null,
  }

  if (isLoading) {
    return (
      <NestedChrome {...chromeProps}>
      <LoadingState label="Loading directory…" variant="rows" />
      </NestedChrome>
    )
  }
  if (isError) {
    return (
      <NestedChrome {...chromeProps}>
      <ErrorState message={isApiError(error) ? error.message : undefined} onRetry={() => refetch()} />
      </NestedChrome>
    )
  }

  return (
    <NestedChrome {...chromeProps}>
      <SearchField value={search} onChangeText={setSearch} placeholder="Search people or roles" />
      {caps.people ? <SegmentedControl options={SORTS} value={sort} onChange={setSort} /> : null}
      <FlatList
        data={filtered}
        keyExtractor={(m) => m.user._id}
        contentContainerStyle={listContent}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} tintColor={colors.accent} />}
        ListHeaderComponent={
          caps.people && members.length ? (
            <View style={styles.header}>
              <View style={styles.stats}>
                <StatCard label="People" value={summary.data?.totalMembers ?? members.length} />
                <StatCard label="Active" value={summary.data?.activeMembers ?? 0} tone="success" />
                <StatCard label="Open work" value={openWork} />
              </View>
              {canInvite ? (
                <Text style={styles.seats}>
                  Company admins: {adminsUsed}/{adminLimit}
                  {adminsUsed >= adminLimit ? ' — admin slots full (the platform sets this limit).' : ''}
                </Text>
              ) : null}
            </View>
          ) : null
        }
        renderItem={({ item }) => {
          const person = item.user
          return (
            <SurfaceCard
              onPress={caps.people ? () => navigation.navigate('PersonAccess', { userId: person._id }) : undefined}
            >
              <View style={styles.row}>
                <Avatar name={person.name} uri={person.avatar} size={40} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {person.name}
                  </Text>
                  <Text style={styles.email} numberOfLines={1}>
                    {person.title || person.email}
                  </Text>
                  {caps.people ? (
                    <Text style={styles.metrics}>
                      {item.open} open · {item.overdue} overdue · {formatTrackedSeconds(item.timeSpent)}
                    </Text>
                  ) : null}
                </View>
                <Pill label={roleLabelFor(person.role, customRoles)} />
                {caps.people ? <Ionicons name="chevron-forward" size={16} color={colors.textMuted} /> : null}
              </View>
            </SurfaceCard>
          )
        }}
        ListEmptyComponent={
          <EmptyState
            title="No teammates yet"
            body={canInvite ? 'Invite someone to join this company.' : undefined}
            action={canInvite ? 'Invite person' : undefined}
            onAction={canInvite ? () => navigation.navigate('InvitePerson') : undefined}
          />
        }
      />
    </NestedChrome>
  )
}

function createStyles(c: AppColors) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    name: { ...typography.bodyStrong, color: c.textPrimary },
    email: { ...typography.caption, color: c.textSecondary },
    metrics: { ...typography.micro, color: c.textMuted, marginTop: 2 },
    header: { gap: spacing.md, marginBottom: spacing.sm },
    stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
    seats: { ...typography.micro, color: c.textMuted },
  })
}
