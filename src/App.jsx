import { useState, useEffect, useMemo } from 'react'
import {
  Calendar,
  CheckCircle2,
  Clock,
  RefreshCw,
  AlertCircle,
  Search,
  Trash2,
  MessageCircle,
  User,
  Phone,
  Check,
  X,
  Lock,
  LogOut,
  ShieldCheck,
  Settings,
  Save,
} from 'lucide-react'
import { supabase } from './supabase'

const CONFIG_DEFAULT = [
  { dia_semana: 1, nombre_dia: 'Lunes', activo: true, hora_inicio: '09:00', hora_fin: '20:00', intervalo_min: 30 },
  { dia_semana: 2, nombre_dia: 'Martes', activo: true, hora_inicio: '09:00', hora_fin: '20:00', intervalo_min: 30 },
  { dia_semana: 3, nombre_dia: 'Miércoles', activo: true, hora_inicio: '09:00', hora_fin: '20:00', intervalo_min: 30 },
  { dia_semana: 4, nombre_dia: 'Jueves', activo: true, hora_inicio: '09:00', hora_fin: '20:00', intervalo_min: 30 },
  { dia_semana: 5, nombre_dia: 'Viernes', activo: true, hora_inicio: '09:00', hora_fin: '20:00', intervalo_min: 30 },
  { dia_semana: 6, nombre_dia: 'Sábado', activo: true, hora_inicio: '09:00', hora_fin: '13:00', intervalo_min: 30 },
  { dia_semana: 0, nombre_dia: 'Domingo', activo: false, hora_inicio: '09:00', hora_fin: '13:00', intervalo_min: 30 },
]

const generarHorariosDesdeConfig = (cfg) => {
  if (!cfg || !cfg.activo) return []
  const [hi, mi] = cfg.hora_inicio.split(':').map(Number)
  const [hf, mf] = cfg.hora_fin.split(':').map(Number)
  const inicioMin = hi * 60 + mi
  const finMin = hf * 60 + mf
  const paso = Number(cfg.intervalo_min) || 30

  if (paso <= 0 || inicioMin > finMin) return []

  const lista = []
  for (let m = inicioMin; m <= finMin; m += paso) {
    const hh = String(Math.floor(m / 60)).padStart(2, '0')
    const mm = String(m % 60).padStart(2, '0')
    lista.push(`${hh}:${mm}`)
  }
  return lista
}

const aFechaLocal = (iso) => {
  const d = new Date(iso)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const aHoraLocal = (iso) => {
  const d = new Date(iso)
  const h = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${h}:${min}`
}

export default function App() {
  const [vista, setVista] = useState('cliente') // 'cliente' | 'dueno'
  const [subVistaDueno, setSubVistaDueno] = useState('agenda') // 'agenda' | 'horarios'
  const [session, setSession] = useState(null)

  // Login dueño
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [logueando, setLogueando] = useState(false)

  // Configuración de horarios desde Supabase
  const [configHorarios, setConfigHorarios] = useState(CONFIG_DEFAULT)
  const [guardandoConfig, setGuardandoConfig] = useState(false)
  const [configGuardadaMsg, setConfigGuardadaMsg] = useState('')

  // Datos de agenda (solo cuando el dueño está logueado)
  const [turnos, setTurnos] = useState([])
  const [cargandoTurnos, setCargandoTurnos] = useState(false)

  // Horarios ocupados públicos (sin exponer datos personales)
  const [horariosOcupados, setHorariosOcupados] = useState(new Set())
  const [cargandoHorarios, setCargandoHorarios] = useState(false)

  // Estado formulario Cliente (declarado ANTES de cualquier useMemo que lo use)
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [fecha, setFecha] = useState(() => {
    const manana = new Date()
    manana.setDate(manana.getDate() + 1)
    return aFechaLocal(manana.toISOString())
  })
  const [hora, setHora] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [turnoCreado, setTurnoCreado] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')

  // Filtros Panel Dueño
  const [filtroEstado, setFiltroEstado] = useState('todos')
  const [busqueda, setBusqueda] = useState('')

  // Calcula los horarios disponibles para la fecha seleccionada según configHorarios
  const horariosDelDia = useMemo(() => {
    if (!fecha) return []
    const [y, m, d] = fecha.split('-').map(Number)
    const diaSemana = new Date(y, m - 1, d).getDay()
    const cfg = configHorarios.find((c) => c.dia_semana === diaSemana)
    return generarHorariosDesdeConfig(cfg)
  }, [fecha, configHorarios])

  // Escucha sesión de Supabase Auth
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })

    return () => subscription.unsubscribe()
  }, [])

  // Cargar configuración de días/horarios (público)
  const cargarConfigHorarios = async () => {
    const { data, error } = await supabase
      .from('horarios_config')
      .select('*')

    if (!error && data && data.length > 0) {
      // Ordenar Lunes (1) a Sábado (6) y Domingo (0) al final
      const orden = [1, 2, 3, 4, 5, 6, 0]
      const ordenados = [...data].sort(
        (a, b) => orden.indexOf(a.dia_semana) - orden.indexOf(b.dia_semana)
      )
      setConfigHorarios(ordenados)
    }
  }

  useEffect(() => {
    cargarConfigHorarios()
  }, [])

  // Cargar horarios ocupados públicos cuando cambia la fecha
  const cargarDisponibilidad = async (fechaSeleccionada = fecha) => {
    setCargandoHorarios(true)
    const { data, error } = await supabase.rpc('horarios_ocupados', {
      fecha_consulta: fechaSeleccionada,
    })

    if (!error && data) {
      setHorariosOcupados(new Set(data.map((r) => r.hora)))
    }
    setCargandoHorarios(false)
  }

  useEffect(() => {
    cargarDisponibilidad(fecha)
  }, [fecha])

  // Cargar todos los turnos (solo autenticado)
  const cargarTurnos = async () => {
    if (!session) return
    setCargandoTurnos(true)
    const { data, error } = await supabase
      .from('turnos')
      .select('*')
      .order('fecha_hora', { ascending: true })

    if (!error && data) setTurnos(data)
    setCargandoTurnos(false)
  }

  useEffect(() => {
    if (vista === 'dueno' && session) {
      cargarTurnos()
      cargarConfigHorarios()
    }
  }, [vista, session])

  useEffect(() => {
    if (hora && (horariosOcupados.has(hora) || !horariosDelDia.includes(hora))) {
      setHora('')
    }
  }, [horariosOcupados, horariosDelDia, hora])

  const handleLogin = async (e) => {
    e.preventDefault()
    setLoginError('')
    setLogueando(true)
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    setLogueando(false)

    if (error) {
      setLoginError('Email o contraseña incorrectos.')
    }
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    setTurnos([])
    setVista('cliente')
  }

  const actualizarDiaConfig = (diaSemana, campo, valor) => {
    setConfigGuardadaMsg('')
    setConfigHorarios((prev) =>
      prev.map((c) =>
        c.dia_semana === diaSemana ? { ...c, [campo]: valor } : c
      )
    )
  }

  const guardarConfigHorarios = async () => {
    setGuardandoConfig(true)
    setConfigGuardadaMsg('')

    const { error } = await supabase
      .from('horarios_config')
      .upsert(configHorarios, { onConflict: 'dia_semana' })

    setGuardandoConfig(false)
    if (error) {
      setConfigGuardadaMsg('❌ Error al guardar: ' + error.message)
    } else {
      setConfigGuardadaMsg('✅ Horarios guardados correctamente.')
    }
  }

  const handleReservar = async (e) => {
    e.preventDefault()
    setErrorMsg('')
    setTurnoCreado(null)

    if (!hora) {
      setErrorMsg('Por favor seleccioná un horario disponible.')
      return
    }

    if (horariosOcupados.has(hora)) {
      setErrorMsg('Ese horario acaba de ser reservado. Elegí otro.')
      return
    }

    const digitos = telefono.replace(/\D/g, '')
    if (digitos.length < 8) {
      setErrorMsg('Ingresá un número de WhatsApp válido (ej: 2477 123456).')
      return
    }

    const telFinal = digitos.startsWith('549')
      ? digitos
      : digitos.startsWith('54')
      ? `549${digitos.slice(2)}`
      : `549${digitos.replace(/^0/, '')}`

    setEnviando(true)
    const fechaHoraISO = new Date(`${fecha}T${hora}:00`).toISOString()

    const { error } = await supabase.from('turnos').insert([
      {
        paciente_nombre: nombre.trim(),
        telefono: telFinal,
        fecha_hora: fechaHoraISO,
        estado: 'pendiente',
        recordatorio_enviado: false,
      },
    ])

    setEnviando(false)

    if (error) {
      setErrorMsg('No se pudo guardar el turno: ' + error.message)
      return
    }

    setTurnoCreado({
      nombre: nombre.trim(),
      telefono: telFinal,
      fecha,
      hora,
    })
    setNombre('')
    setTelefono('')
    setHora('')
    cargarDisponibilidad(fecha)
  }

  const cambiarEstado = async (id, nuevoEstado) => {
    const { error } = await supabase
      .from('turnos')
      .update({ estado: nuevoEstado })
      .eq('id', id)

    if (!error) {
      setTurnos((prev) =>
        prev.map((t) => (t.id === id ? { ...t, estado: nuevoEstado } : t))
      )
    }
  }

  const eliminarTurno = async (id) => {
    const { error } = await supabase.from('turnos').delete().eq('id', id)
    if (!error) {
      setTurnos((prev) => prev.filter((t) => t.id !== id))
      cargarDisponibilidad(fecha)
    }
  }

  const contadores = useMemo(() => {
    return {
      todos: turnos.length,
      confirmado: turnos.filter((t) => t.estado === 'confirmado').length,
      pendiente: turnos.filter((t) => t.estado === 'pendiente').length,
      reprogramar: turnos.filter((t) => t.estado === 'reprogramar').length,
    }
  }, [turnos])

  const turnosPorDia = useMemo(() => {
    const filtrados = turnos.filter((t) => {
      const coincideEstado =
        filtroEstado === 'todos' ? true : t.estado === filtroEstado
      const q = busqueda.toLowerCase().trim()
      const coincideTexto =
        !q ||
        t.paciente_nombre.toLowerCase().includes(q) ||
        t.telefono.includes(q)
      return coincideEstado && coincideTexto
    })

    const grupos = {}
    filtrados.forEach((t) => {
      const key = aFechaLocal(t.fecha_hora)
      if (!grupos[key]) grupos[key] = []
      grupos[key].push(t)
    })

    return Object.entries(grupos).sort(([a], [b]) => a.localeCompare(b))
  }, [turnos, filtroEstado, busqueda])

  const badgeEstado = (estado) => {
    if (estado === 'confirmado') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5" /> Confirmado
        </span>
      )
    }
    if (estado === 'reprogramar') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-medium text-rose-800">
          <AlertCircle className="h-3.5 w-3.5" /> Reprogramar
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
        <Clock className="h-3.5 w-3.5" /> Pendiente
      </span>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5">
          <button
            onClick={() => setVista('cliente')}
            className="flex items-center gap-2.5 font-semibold text-slate-900"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <Calendar className="h-4 w-4" />
            </div>
            <span className="tracking-tight">Turnos & Agenda</span>
          </button>

          <div className="flex items-center gap-2">
            {vista === 'dueno' && session && (
              <button
                onClick={handleLogout}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                <LogOut className="h-3.5 w-3.5" /> Salir
              </button>
            )}
            <button
              onClick={() => setVista(vista === 'cliente' ? 'dueno' : 'cliente')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                vista === 'dueno'
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              {vista === 'cliente' ? 'Acceso Dueño' : 'Ver página cliente'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        {vista === 'cliente' ? (
          <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            {turnoCreado ? (
              <div className="text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-xl font-semibold text-slate-900">
                  ¡Turno reservado!
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  24 hs antes te enviaremos un WhatsApp automático para confirmar o reprogramar.
                </p>

                <div className="mt-6 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Nombre</span>
                    <span className="font-medium text-slate-900">{turnoCreado.nombre}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Fecha</span>
                    <span className="font-medium text-slate-900">{turnoCreado.fecha}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Horario</span>
                    <span className="font-medium text-slate-900">{turnoCreado.hora} hs</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">WhatsApp</span>
                    <span className="font-medium text-slate-900">+{turnoCreado.telefono}</span>
                  </div>
                </div>

                <button
                  onClick={() => setTurnoCreado(null)}
                  className="mt-6 w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-emerald-700"
                >
                  Sacar otro turno
                </button>
              </div>
            ) : (
              <>
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                  Reservá tu turno
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  Elegí el día y un horario disponible. Los horarios en gris ya están reservados.
                </p>

                {errorMsg && (
                  <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                    {errorMsg}
                  </div>
                )}

                <form onSubmit={handleReservar} className="mt-6 space-y-5">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      1. Elegí el día
                    </label>
                    <input
                      type="date"
                      required
                      value={fecha}
                      onChange={(e) => setFecha(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label className="block text-sm font-medium text-slate-700">
                        2. Elegí un horario disponible
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          cargarDisponibilidad(fecha)
                          cargarConfigHorarios()
                        }}
                        className="text-xs font-medium text-emerald-600 hover:underline"
                      >
                        {cargandoHorarios ? 'Actualizando...' : 'Actualizar'}
                      </button>
                    </div>

                    <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
                      {horariosDelDia.length === 0 ? (
                        <div className="col-span-full rounded-xl border border-dashed border-slate-300 bg-slate-50 py-4 text-center text-xs font-medium text-slate-500">
                          Este día no hay atención. Elegí otro día.
                        </div>
                      ) : (
                        horariosDelDia.map((h) => {
                          const ocupado = horariosOcupados.has(h)
                          const seleccionado = hora === h

                          return (
                            <button
                              type="button"
                              key={h}
                              disabled={ocupado}
                              onClick={() => setHora(h)}
                              className={`flex items-center justify-center gap-1 rounded-xl border py-2.5 text-xs font-semibold transition ${
                                ocupado
                                  ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through'
                                  : seleccionado
                                  ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-400 hover:bg-emerald-50'
                              }`}
                            >
                              {ocupado && <Lock className="h-3 w-3" />}
                              {h}
                            </button>
                          )
                        })
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      3. Tu nombre completo
                    </label>
                    <div className="relative mt-1.5">
                      <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={nombre}
                        onChange={(e) => setNombre(e.target.value)}
                        placeholder="Ej: Juan Pérez"
                        className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      4. Tu WhatsApp
                    </label>
                    <div className="mt-1.5 flex rounded-xl border border-slate-300 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20">
                      <span className="inline-flex items-center gap-1 rounded-l-xl border-r border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-600">
                        <Phone className="h-3.5 w-3.5 text-slate-400" /> +54 9
                      </span>
                      <input
                        type="tel"
                        required
                        value={telefono}
                        onChange={(e) => setTelefono(e.target.value)}
                        placeholder="2477 123456"
                        className="w-full rounded-r-xl px-3 py-2.5 text-sm focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={enviando || !hora}
                    className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {enviando
                      ? 'Confirmando...'
                      : hora
                      ? `Confirmar turno (${hora} hs)`
                      : 'Seleccioná un horario'}
                  </button>
                </form>
              </>
            )}
          </div>
        ) : !session ? (
          /* Pantalla de Login para el Dueño */
          <div className="mx-auto max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-center text-xl font-semibold text-slate-900">
              Acceso Dueño
            </h1>
            <p className="mt-1 text-center text-sm text-slate-500">
              Iniciá sesión para gestionar tu agenda y tus horarios.
            </p>

            {loginError && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                {loginError}
              </div>
            )}

            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@email.com"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Contraseña</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                />
              </div>

              <button
                type="submit"
                disabled={logueando}
                className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
              >
                {logueando ? 'Ingresando...' : 'Ingresar'}
              </button>
            </form>
          </div>
        ) : (
          /* Panel Dueño Autenticado */
          <div className="space-y-6">
            {/* Sub-navegación Agenda / Horarios */}
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              <button
                onClick={() => setSubVistaDueno('agenda')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium transition ${
                  subVistaDueno === 'agenda'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Calendar className="h-4 w-4" /> Agenda de turnos
              </button>
              <button
                onClick={() => setSubVistaDueno('horarios')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium transition ${
                  subVistaDueno === 'horarios'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Settings className="h-4 w-4" /> Configurar horarios
              </button>
            </div>

            {subVistaDueno === 'agenda' ? (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <p className="text-xs font-medium text-slate-500">Total turnos</p>
                    <p className="mt-1 text-2xl font-bold text-slate-900">{contadores.todos}</p>
                  </div>
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-sm">
                    <p className="text-xs font-medium text-emerald-700">Confirmados</p>
                    <p className="mt-1 text-2xl font-bold text-emerald-800">{contadores.confirmado}</p>
                  </div>
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-sm">
                    <p className="text-xs font-medium text-amber-700">Pendientes</p>
                    <p className="mt-1 text-2xl font-bold text-amber-800">{contadores.pendiente}</p>
                  </div>
                  <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-sm">
                    <p className="text-xs font-medium text-rose-700">A reprogramar</p>
                    <p className="mt-1 text-2xl font-bold text-rose-800">{contadores.reprogramar}</p>
                  </div>
                </div>

                <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'todos', label: 'Todos' },
                      { id: 'confirmado', label: 'Confirmados' },
                      { id: 'pendiente', label: 'Pendientes' },
                      { id: 'reprogramar', label: 'Reprogramar' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        onClick={() => setFiltroEstado(f.id)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                          filtroEstado === f.id
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative w-full sm:w-56">
                      <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        value={busqueda}
                        onChange={(e) => setBusqueda(e.target.value)}
                        placeholder="Buscar paciente..."
                        className="w-full rounded-xl border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-slate-500 focus:outline-none"
                      />
                    </div>
                    <button
                      onClick={cargarTurnos}
                      title="Actualizar agenda"
                      className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50"
                    >
                      <RefreshCw className={`h-4 w-4 ${cargandoTurnos ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                {turnosPorDia.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-400">
                    {cargandoTurnos
                      ? 'Cargando agenda...'
                      : 'No hay turnos registrados para mostrar.'}
                  </div>
                ) : (
                  <div className="space-y-6">
                    {turnosPorDia.map(([diaKey, lista]) => {
                      const [y, m, d] = diaKey.split('-')
                      const fechaObj = new Date(Number(y), Number(m) - 1, Number(d))
                      const tituloDia = fechaObj.toLocaleDateString('es-AR', {
                        weekday: 'long',
                        day: 'numeric',
                        month: 'long',
                      })

                      return (
                        <section key={diaKey} className="space-y-3">
                          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                            <h2 className="text-sm font-semibold capitalize text-slate-800">
                              {tituloDia}
                            </h2>
                            <span className="text-xs font-medium text-slate-500">
                              {lista.length} turno{lista.length !== 1 ? 's' : ''}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {lista.map((t) => (
                              <div
                                key={t.id}
                                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <div className="text-lg font-bold text-slate-900">
                                      {aHoraLocal(t.fecha_hora)} hs
                                    </div>
                                    <div className="mt-0.5 font-medium text-slate-800">
                                      {t.paciente_nombre}
                                    </div>
                                    <div className="text-xs text-slate-500">+{t.telefono}</div>
                                  </div>
                                  {badgeEstado(t.estado)}
                                </div>

                                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                                  <span className="text-[11px] font-medium text-slate-400">
                                    Recordatorio: {t.recordatorio_enviado ? 'Enviado' : 'En espera'}
                                  </span>

                                  <div className="flex items-center gap-1">
                                    <button
                                      title="Confirmar"
                                      onClick={() => cambiarEstado(t.id, 'confirmado')}
                                      className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50"
                                    >
                                      <Check className="h-4 w-4" />
                                    </button>
                                    <button
                                      title="Marcar reprogramar"
                                      onClick={() => cambiarEstado(t.id, 'reprogramar')}
                                      className="rounded-lg p-1.5 text-amber-600 hover:bg-amber-50"
                                    >
                                      <X className="h-4 w-4" />
                                    </button>
                                    <a
                                      title="Abrir WhatsApp"
                                      href={`https://wa.me/${t.telefono}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                                    >
                                      <MessageCircle className="h-4 w-4" />
                                    </a>
                                    <button
                                      title="Cancelar y liberar horario"
                                      onClick={() => eliminarTurno(t.id)}
                                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </section>
                      )
                    })}
                  </div>
                )}
              </>
            ) : (
              /* Pestaña de configuración de días y horarios */
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      Días y horarios de atención
                    </h2>
                    <p className="text-sm text-slate-500">
                      Activá o desactivá días y ajustá el rango e intervalo. Los cambios impactan al instante en la web de reservas.
                    </p>
                  </div>

                  <button
                    onClick={guardarConfigHorarios}
                    disabled={guardandoConfig}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    {guardandoConfig ? 'Guardando...' : 'Guardar cambios'}
                  </button>
                </div>

                {configGuardadaMsg && (
                  <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-medium text-slate-800">
                    {configGuardadaMsg}
                  </div>
                )}

                <div className="mt-5 divide-y divide-slate-100">
                  {configHorarios.map((dia) => (
                    <div
                      key={dia.dia_semana}
                      className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <label className="flex w-36 cursor-pointer items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={dia.activo}
                          onChange={(e) =>
                            actualizarDiaConfig(dia.dia_semana, 'activo', e.target.checked)
                          }
                          className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span
                          className={`text-sm font-semibold ${
                            dia.activo ? 'text-slate-900' : 'text-slate-400 line-through'
                          }`}
                        >
                          {dia.nombre_dia}
                        </span>
                      </label>

                      <div className={`flex flex-wrap items-center gap-2 ${!dia.activo ? 'opacity-40 pointer-events-none' : ''}`}>
                        <div className="flex items-center gap-1.5 text-xs text-slate-500">
                          <span>Desde</span>
                          <input
                            type="time"
                            value={dia.hora_inicio}
                            onChange={(e) =>
                              actualizarDiaConfig(dia.dia_semana, 'hora_inicio', e.target.value)
                            }
                            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900"
                          />
                        </div>

                        <div className="flex items-center gap-1.5 text-xs text-slate-500">
                          <span>Hasta</span>
                          <input
                            type="time"
                            value={dia.hora_fin}
                            onChange={(e) =>
                              actualizarDiaConfig(dia.dia_semana, 'hora_fin', e.target.value)
                            }
                            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900"
                          />
                        </div>

                        <div className="flex items-center gap-1.5 text-xs text-slate-500">
                          <span>Cada</span>
                          <select
                            value={dia.intervalo_min}
                            onChange={(e) =>
                              actualizarDiaConfig(
                                dia.dia_semana,
                                'intervalo_min',
                                Number(e.target.value)
                              )
                            }
                            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900"
                          >
                            <option value={15}>15 min</option>
                            <option value={20}>20 min</option>
                            <option value={30}>30 min</option>
                            <option value={45}>45 min</option>
                            <option value={60}>60 min</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
