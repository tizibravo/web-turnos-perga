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
} from 'lucide-react'
import { supabase } from './supabase'

const HORARIOS_SUGERIDOS = [
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
]

export default function App() {
  const [vista, setVista] = useState('reservar') // 'reservar' | 'admin'

  // Estado formulario
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [fecha, setFecha] = useState(() => {
    const manana = new Date()
    manana.setDate(manana.getDate() + 1)
    return manana.toISOString().split('T')[0]
  })
  const [hora, setHora] = useState('10:00')
  const [enviando, setEnviando] = useState(false)
  const [turnoCreado, setTurnoCreado] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')

  // Estado panel admin
  const [turnos, setTurnos] = useState([])
  const [cargandoTurnos, setCargandoTurnos] = useState(false)
  const [filtroEstado, setFiltroEstado] = useState('todos')
  const [busqueda, setBusqueda] = useState('')

  const cargarTurnos = async () => {
    setCargandoTurnos(true)
    const { data, error } = await supabase
      .from('turnos')
      .select('*')
      .order('fecha_hora', { ascending: true })

    if (!error && data) setTurnos(data)
    setCargandoTurnos(false)
  }

  useEffect(() => {
    if (vista === 'admin') cargarTurnos()
  }, [vista])

  const handleReservar = async (e) => {
    e.preventDefault()
    setErrorMsg('')
    setTurnoCreado(null)

    const digitos = telefono.replace(/\D/g, '')
    if (digitos.length < 8) {
      setErrorMsg('Ingresá un número de WhatsApp válido (ej: 2477 123456).')
      return
    }

    // Normaliza a formato Argentina 549...
    const telFinal = digitos.startsWith('549')
      ? digitos
      : digitos.startsWith('54')
      ? `549${digitos.slice(2)}`
      : `549${digitos.replace(/^0/, '')}`

    setEnviando(true)
    const fechaHoraISO = new Date(`${fecha}T${hora}:00`).toISOString()

    const nuevoTurno = {
      paciente_nombre: nombre.trim(),
      telefono: telFinal,
      fecha_hora: fechaHoraISO,
      estado: 'pendiente',
      recordatorio_enviado: false,
    }

    const { error } = await supabase.from('turnos').insert([nuevoTurno])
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

  const turnosFiltrados = useMemo(() => {
    return turnos.filter((t) => {
      const coincideEstado =
        filtroEstado === 'todos' ? true : t.estado === filtroEstado
      const q = busqueda.toLowerCase().trim()
      const coincideTexto =
        !q ||
        t.paciente_nombre.toLowerCase().includes(q) ||
        t.telefono.includes(q)
      return coincideEstado && coincideTexto
    })
  }, [turnos, filtroEstado, busqueda])

  const badgeEstado = (estado) => {
    if (estado === 'confirmado') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5" /> Confirmado
        </span>
      )
    }
    if (estado === 'reprogramar') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-medium text-rose-800">
          <AlertCircle className="h-3.5 w-3.5" /> Reprogramar
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">
        <Clock className="h-3.5 w-3.5" /> Pendiente
      </span>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-2.5 font-semibold text-slate-900">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <Calendar className="h-4 w-4" />
            </div>
            <span className="tracking-tight">Turnos & Recordatorios</span>
          </div>

          <div className="flex rounded-xl bg-slate-100 p-1">
            <button
              onClick={() => setVista('reservar')}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                vista === 'reservar'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Reservar turno
            </button>
            <button
              onClick={() => setVista('admin')}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                vista === 'admin'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Panel Profesional
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        {vista === 'reservar' ? (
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
                  Un día antes te vamos a mandar un WhatsApp automático para confirmar.
                </p>

                <div className="mt-6 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Paciente</span>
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
                  Elegí el día y horario. Te recordamos por WhatsApp 24 hs antes para que no te olvides.
                </p>

                {errorMsg && (
                  <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                    {errorMsg}
                  </div>
                )}

                <form onSubmit={handleReservar} className="mt-6 space-y-5">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Nombre completo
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
                      WhatsApp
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
                        className="w-full rounded-r-xl py-2.5 px-3 text-sm focus:outline-none"
                      />
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      Característica sin 0 y número sin 15.
                    </p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Fecha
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
                    <label className="block text-sm font-medium text-slate-700">
                      Elegí un horario
                    </label>
                    <div className="mt-1.5 grid grid-cols-5 gap-2">
                      {HORARIOS_SUGERIDOS.map((h) => (
                        <button
                          type="button"
                          key={h}
                          onClick={() => setHora(h)}
                          className={`rounded-lg border py-2 text-xs font-medium transition ${
                            hora === h
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50'
                          }`}
                        >
                          {h}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={enviando}
                    className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {enviando ? 'Guardando turno...' : 'Confirmar reserva'}
                  </button>
                </form>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Tarjetas de resumen */}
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

            {/* Tabla principal */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h1 className="text-xl font-semibold text-slate-900">Agenda de turnos</h1>
                  <p className="text-sm text-slate-500">
                    Se actualiza solo cuando el paciente responde 1 o 2 en WhatsApp.
                  </p>
                </div>
                <button
                  onClick={cargarTurnos}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  <RefreshCw className={`h-4 w-4 ${cargandoTurnos ? 'animate-spin' : ''}`} />
                  Actualizar
                </button>
              </div>

              {/* Buscador y filtros */}
              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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

                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder="Buscar paciente o tel..."
                    className="w-full rounded-xl border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-slate-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-5 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="py-3 pr-4">Paciente</th>
                      <th className="py-3 pr-4">Fecha y hora</th>
                      <th className="py-3 pr-4">Estado</th>
                      <th className="py-3 pr-4">Recordatorio</th>
                      <th className="py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {turnosFiltrados.length === 0 ? (
                      <tr>
                        <td colSpan="5" className="py-10 text-center text-slate-400">
                          {cargandoTurnos
                            ? 'Cargando turnos...'
                            : 'No hay turnos que coincidan con el filtro.'}
                        </td>
                      </tr>
                    ) : (
                      turnosFiltrados.map((t) => {
                        const d = new Date(t.fecha_hora)
                        return (
                          <tr key={t.id} className="hover:bg-slate-50/80">
                            <td className="py-3.5 pr-4">
                              <div className="font-medium text-slate-900">
                                {t.paciente_nombre}
                              </div>
                              <div className="text-xs text-slate-500">+{t.telefono}</div>
                            </td>
                            <td className="py-3.5 pr-4 text-slate-700">
                              <div className="font-medium">
                                {d.toLocaleDateString('es-AR')}
                              </div>
                              <div className="text-xs text-slate-500">
                                {d.toLocaleTimeString('es-AR', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  hour12: false,
                                })}{' '}
                                hs
                              </div>
                            </td>
                            <td className="py-3.5 pr-4">{badgeEstado(t.estado)}</td>
                            <td className="py-3.5 pr-4 text-xs text-slate-500">
                              {t.recordatorio_enviado ? 'Enviado' : 'En espera'}
                            </td>
                            <td className="py-3.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  title="Marcar confirmado"
                                  onClick={() => cambiarEstado(t.id, 'confirmado')}
                                  className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50"
                                >
                                  <Check className="h-4 w-4" />
                                </button>
                                <button
                                  title="Marcar a reprogramar"
                                  onClick={() => cambiarEstado(t.id, 'reprogramar')}
                                  className="rounded-lg p-1.5 text-amber-600 hover:bg-amber-50"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                                <a
                                  title="Escribir por WhatsApp"
                                  href={`https://wa.me/${t.telefono}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                                >
                                  <MessageCircle className="h-4 w-4" />
                                </a>
                                <button
                                  title="Eliminar turno"
                                  onClick={() => eliminarTurno(t.id)}
                                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
