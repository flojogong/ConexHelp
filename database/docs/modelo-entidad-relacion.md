# Modelo entidad-relación

Relaciones principales:

- Roles 1:N Usuarios; Usuarios 1:0..1 Trabajadores.
- Departamentos 1:N Trabajadores, Activos e Incidencias.
- Trabajadores N:M Especialidades mediante Trabajador_Especialidad.
- Trabajadores 1:N Certificaciones, Activos asignados, Incidencias solicitadas/asignadas y artículos creados.
- Activos, Categorías, Canales, Prioridades, Estados y SLA se relacionan con Incidencias.
- Incidencias 1:N Comentarios, Historial_Incidencias, Notificaciones, Valoraciones y Ejecuciones_Automatizaciones.
- Categorías 1:N Articulos_Conocimiento; Usuarios 1:N Notificaciones y Valoraciones.

Las listas de causas, pasos y comandos de los artículos son datos JSON dentro del artículo; comentarios, historial, especialidades, certificaciones y valoraciones son entidades propias con claves foráneas. El diagrama se puede reproducir en Mermaid con estas relaciones.

```mermaid
erDiagram
  ROLES ||--o{ USUARIOS : asigna
  USUARIOS ||--o| TRABAJADORES : identifica
  ORGANIZACIONES ||--o{ DEPARTAMENTOS : agrupa
  DEPARTAMENTOS ||--o{ TRABAJADORES : organiza
  DEPARTAMENTOS ||--o{ ACTIVOS : contiene
  TRABAJADORES ||--o{ CERTIFICACIONES : obtiene
  TRABAJADORES ||--o{ TRABAJADOR_ESPECIALIDAD : tiene
  ESPECIALIDADES ||--o{ TRABAJADOR_ESPECIALIDAD : clasifica
  TRABAJADORES ||--o{ INCIDENCIAS : solicita
  TRABAJADORES ||--o{ INCIDENCIAS : atiende
  ACTIVOS ||--o{ INCIDENCIAS : afecta
  CATEGORIAS ||--o{ INCIDENCIAS : clasifica
  CANALES ||--o{ INCIDENCIAS : recibe
  PRIORIDADES ||--o{ INCIDENCIAS : prioriza
  ESTADOS ||--o{ INCIDENCIAS : controla
  SLA ||--o{ INCIDENCIAS : mide
  INCIDENCIAS ||--o{ COMENTARIOS : recibe
  INCIDENCIAS ||--o{ HISTORIAL_INCIDENCIAS : registra
  INCIDENCIAS ||--o{ NOTIFICACIONES : genera
  USUARIOS ||--o{ NOTIFICACIONES : recibe
  INCIDENCIAS ||--o{ VALORACIONES : recibe
  CATEGORIAS ||--o{ ARTICULOS_CONOCIMIENTO : organiza
  TRABAJADORES ||--o{ ARTICULOS_CONOCIMIENTO : redacta
  INCIDENCIAS ||--o{ EJECUCIONES_AUTOMATIZACIONES : referencia
```
