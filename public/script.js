document.addEventListener("DOMContentLoaded", () => {
  const accessToken = sessionStorage.getItem("conexHelpToken");
  let sessionUser = null;
  try { sessionUser = JSON.parse(sessionStorage.getItem("conexHelpUser") || "null"); } catch {}
  if (!accessToken || !sessionUser) { window.location.replace("/login.html"); return; }
  const $ = (selector) => document.querySelector(selector);
  const body = $("#ticket-rows");
  const emptyResults = $("#empty-results");
  const form = $("#ticket-form");
  const dialog = $("#nueva-incidencia");
  const search = $("#ticket-search");
  const filters = {
    status: $("#filter-status"), priority: $("#filter-priority"),
    department: $("#filter-department"), channel: $("#filter-channel")
  };
  const quickButtons = [...document.querySelectorAll("[data-quick-filter]")];
  const normalize = (value) => String(value || "").toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const roleLabels = { employee: "Empleado", technician: "Técnico", supportManager: "Responsable de soporte", administrator: "Administrador del sistema" };
  const actionLabels = { "cambio-estado": "Cambio de estado", "confirmacion-usuario": "Cierre confirmado", resolucion: "Resolución", asignacion: "Asignación", "incidencia-tomada": "Incidencia tomada", clasificacion: "Clasificación", escalamiento: "Escalamiento", comentario: "Comentario" };
  const managementRoles = ["supportManager","administrator"];
  const canCreateIncidents = ["employee","supportManager","administrator"].includes(sessionUser.role);
  const displayName = sessionUser.name || sessionUser.email;
  const sessionInitials = displayName.split(/\s+/).slice(0,2).map((part)=>part[0]||"").join("").toLocaleUpperCase("es");
  const sidebarRole=sessionUser.role==="technician"?`Técnico · Nivel ${String(sessionUser.supportLevelId||"L1").replace("L","")}`:sessionUser.role==="supportManager"?"Coordinación de soporte":sessionUser.role==="administrator"?"Administración del sistema":"Empleado";
  ["#topbar-name","#sidebar-name"].forEach((selector)=>{ if($(selector))$(selector).textContent=displayName; });
  ["#topbar-role"].forEach((selector)=>{ if($(selector))$(selector).textContent=roleLabels[sessionUser.role]||sessionUser.role; });
  if($("#sidebar-role"))$("#sidebar-role").textContent=sidebarRole;
  ["#topbar-avatar","#sidebar-avatar"].forEach((selector)=>{ if($(selector))$(selector).textContent=sessionInitials; });
  if(["employee","technician"].includes(sessionUser.role)){
    document.querySelectorAll('[data-view="reports"],[data-view="team"]').forEach((link)=>{link.hidden=true;});
    ["#informes","#equipo-niveles"].forEach((selector)=>{const section=$(selector);if(section)section.hidden=true;});
  }
  if(!canCreateIncidents){["#open-ticket-form",'.footer__links a[href="#nueva-incidencia"]'].forEach((selector)=>{const item=$(selector);if(item)item.hidden=true;});}
  $("#logout-button")?.addEventListener("click",()=>{sessionStorage.removeItem("conexHelpToken");sessionStorage.removeItem("conexHelpUser");window.location.replace("/login.html");});
  const requesterInput=$("#requester-name");
  const escapeClass = (value) => String(value || "").replace(/[^a-z0-9-]/gi, "");
  let store;
  let quickFilter = "all";
  let selectedIncidentId = "INC-0382";
  let visibleIncidents = [];

  function lookup(collection, id) { return collection?.find((item) => item.id === id); }
  function displayDate(value, withTime = true) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat("es-ES", withTime
      ? { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }
      : { day: "2-digit", month: "short", year: "numeric" }).format(date).replace(".", "");
  }
  function personName(id) {
    return lookup(store.users, id)?.fullName || lookup(store.technicians, id)?.fullName || "Sin asignar";
  }
  function selectOptions(selector, values, placeholder, includeAll = false) {
    const select = $(selector);
    if (!select) return;
    select.replaceChildren();
    const first = document.createElement("option");
    first.value = includeAll ? "all" : "";
    first.textContent = placeholder;
    select.append(first);
    values.forEach((value) => {
      const option = document.createElement("option");
      option.value = value.id;
      option.textContent = value.name || value.fullName;
      select.append(option);
    });
  }
  function fillCatalogControls() {
    const previousFilterValues=Object.fromEntries(Object.entries(filters).map(([key,select])=>[key,select?.value||"all"]));
    selectOptions("#filter-status", store.catalogs.statuses, "Todos los estados", true);
    selectOptions("#filter-priority", store.catalogs.priorities, "Todas las prioridades", true);
    selectOptions("#filter-department", store.departments, "Todos los departamentos", true);
    selectOptions("#filter-channel", store.catalogs.channels, "Todos los canales", true);
    Object.entries(filters).forEach(([key,select])=>{if(select&&[...select.options].some(option=>option.value===previousFilterValues[key]))select.value=previousFilterValues[key];});
    const departmentChoices=store.departments.filter((department)=>department.active!==false);
    selectOptions("#department", departmentChoices, "Selecciona un departamento");
    selectOptions("#channel", store.catalogs.channels, "Selecciona el canal");
    selectOptions("#category", store.catalogs.categories, "Selecciona una categoría");
    selectOptions("#priority", store.catalogs.priorities, "Selecciona prioridad");
    selectOptions("#level", store.supportLevels, "Selecciona nivel");
    const requesters=managementRoles.includes(sessionUser.role)?(store.requesters||[]):[{id:sessionUser.workerId,fullName:sessionUser.name||sessionUser.email}];
    selectOptions("#requester-name",requesters,managementRoles.includes(sessionUser.role)?"Selecciona un empleado":"Tu cuenta");
    if(requesterInput&&sessionUser.role==="employee"){requesterInput.value=sessionUser.workerId||"";requesterInput.disabled=true;requesterInput.required=false;}
    const availableTechnicians=store.technicians.filter(tech=>{
      const load=store.technicianWorkload?.find(item=>item.id===tech.id||item.workerId===tech.workerId);
      return tech.status==="active"&&tech.availability==="available"&&(load?.currentLoad||0)<(load?.capacity||tech.maxConcurrentTickets||0);
    });
    selectOptions("#assigned", managementRoles.includes(sessionUser.role)?availableTechnicians:[], "Por asignar");
    if(sessionUser.role==="employee"){
      const assignmentField=$("#assigned")?.closest(".form-field");
      if(assignmentField)assignmentField.hidden=true;
    }
    if(!managementRoles.includes(sessionUser.role)){
      const assignmentField=$("#assigned")?.closest(".form-field");
      if(assignmentField)assignmentField.hidden=true;
    }
  }
  function initials(name) {
    return String(name || "?").split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toLocaleUpperCase("es");
  }
  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  async function apiRequest(url,{method="GET",body:payload}={}){
    const headers={Authorization:"Bearer "+accessToken};
    if(payload!==undefined)headers["Content-Type"]="application/json";
    if(["POST","PATCH","PUT","DELETE"].includes(method))headers["Idempotency-Key"]=crypto.randomUUID();
    const response=await fetch(url,{method,headers,body:payload===undefined?undefined:JSON.stringify(payload)});
    const result=await response.json().catch(()=>({}));
    if(response.status===401){sessionStorage.removeItem("conexHelpToken");sessionStorage.removeItem("conexHelpUser");window.location.replace("/login.html");throw new Error("La sesión caducó.");}
    if(!response.ok)throw new Error(result.error||"No se pudo completar la operación.");
    return result;
  }

  function makeActionForm(title,fields,buttonText,submitAction){
    const actionForm=element("form","detail-action-form");
    actionForm.append(element("h4","",title));
    const selects=[];
    fields.forEach((field)=>{
      const wrapper=element("label","detail-action-field");wrapper.append(element("span","",field.label));
      const select=element("select");select.name=field.name;select.required=true;
      field.options.forEach((choice)=>{const option=element("option","",choice.label);option.value=choice.value;select.append(option);});
      if(field.value)select.value=field.value;
      wrapper.append(select);actionForm.append(wrapper);selects.push(select);
    });
    const submit=element("button","button button--primary",buttonText);submit.type="submit";actionForm.append(submit);
    actionForm.addEventListener("submit",async(event)=>{
      event.preventDefault();submit.disabled=true;
      try{await submitAction(Object.fromEntries(new FormData(actionForm)));await loadStore();$("#detail-action-feedback").textContent="Cambios guardados correctamente.";}
      catch(error){$("#detail-action-feedback").textContent=error.message;}
      finally{submit.disabled=false;}
    });
    return actionForm;
  }

  function makeCommentForm(incident){
    const commentForm=element("form","detail-action-form");commentForm.append(element("h4","","Añadir seguimiento"));
    const label=element("label","detail-action-field");label.append(element("span","","Comentario"));
    const input=element("textarea");input.name="texto";input.rows=2;input.maxLength=2000;input.required=true;input.placeholder="Escribe una actualización breve…";label.append(input);commentForm.append(label);
    const submit=element("button","button button--primary","Añadir comentario");submit.type="submit";commentForm.append(submit);
    commentForm.addEventListener("submit",async(event)=>{event.preventDefault();submit.disabled=true;try{await apiRequest(`/api/incidencias/${incident.id}/comentarios`,{method:"POST",body:{texto:input.value}});await loadStore();$("#detail-action-feedback").textContent="Comentario registrado.";}catch(error){$("#detail-action-feedback").textContent=error.message;}finally{submit.disabled=false;}});
    return commentForm;
  }

  function makeResolutionForm(incident,title="Documentar solución"){
    const resolutionForm=element("form","detail-action-form");resolutionForm.append(element("h4","",title));
    const label=element("label","detail-action-field");label.append(element("span","","Actuación y solución"));
    const input=element("textarea");input.name="resolution";input.rows=2;input.maxLength=2000;input.required=true;input.placeholder="Resume el diagnóstico y la solución aplicada…";label.append(input);resolutionForm.append(label);
    const submit=element("button","button button--primary","Marcar como resuelta");submit.type="submit";resolutionForm.append(submit);
    resolutionForm.addEventListener("submit",async(event)=>{event.preventDefault();submit.disabled=true;try{await apiRequest(`/api/incidencias/${incident.id}/resolucion`,{method:"PATCH",body:{resolution:input.value}});await loadStore();$("#detail-action-feedback").textContent="Solución documentada; pendiente de confirmación del usuario.";}catch(error){$("#detail-action-feedback").textContent=error.message;}finally{submit.disabled=false;}});
    return resolutionForm;
  }

  function renderIncidentActions(incident){
    const section=$("#detail-actions"),content=$("#detail-actions-content");content.replaceChildren();section.hidden=false;
    $("#detail-action-role").textContent=roleLabels[sessionUser.role]||sessionUser.role;
    $("#detail-actions-title").textContent=sessionUser.role==="supportManager"?"Coordinar atención":sessionUser.role==="administrator"?"Administrar incidencia":"Acciones de tu perfil";
    $("#detail-action-feedback").textContent="";
    if(managementRoles.includes(sessionUser.role)){
      const activeTechs=store.technicians.filter(tech=>{
        const load=store.technicianWorkload?.find(item=>item.id===tech.id||item.workerId===tech.workerId);
        return tech.status==="active"&&(tech.availability==="available"||tech.id===incident.assignedTechnicianId)&&((load?.currentLoad||0)<(load?.capacity||tech.maxConcurrentTickets||0)||tech.id===incident.assignedTechnicianId);
      });
      if(activeTechs.length&&!['resolved','closed'].includes(incident.statusId)){
        const options=activeTechs.map(tech=>({value:tech.id,label:`${tech.fullName} · ${tech.team||"Soporte"}`}));
        const buttonLabel=incident.assignedTechnicianId?"Guardar asignación":"Asignar técnico";
        content.append(makeActionForm("Asignar técnico responsable",[{name:"tecnicoId",label:"Técnico disponible",options,value:incident.assignedTechnicianId}],buttonLabel,async(data)=>{await apiRequest(`/api/incidencias/${incident.id}/asignacion`,{method:"POST",body:{tecnicoId:data.tecnicoId}});}));
      }
      const optionsFor=(values)=>values.map(item=>({value:item.id,label:item.name}));
      content.append(makeActionForm("Clasificar incidencia",[
        {name:"categoryId",label:"Categoría",options:optionsFor(store.catalogs.categories),value:incident.categoryId},
        {name:"priorityId",label:"Prioridad",options:optionsFor(store.catalogs.priorities),value:incident.priorityId},
        {name:"supportLevelId",label:"Nivel de soporte",options:optionsFor(store.supportLevels),value:incident.supportLevelId}
      ],"Guardar clasificación",async(data)=>{await apiRequest(`/api/incidencias/${incident.id}/clasificacion`,{method:"PATCH",body:data});}));
      const statuses=store.catalogs.statuses.filter(status=>["new","in-progress","waiting-user"].includes(status.id)).map(status=>({value:status.id,label:status.name}));
      if(!["resolved","closed"].includes(incident.statusId))content.append(makeActionForm("Actualizar estado",[{name:"statusId",label:"Nuevo estado",options:statuses,value:incident.statusId}],"Actualizar estado",async(data)=>{await apiRequest(`/api/incidencias/${incident.id}/estado`,{method:"PATCH",body:data});}));
      const currentLevel=Number(String(incident.supportLevelId||"L1").replace("L",""));
      const nextLevels=store.supportLevels.filter(level=>Number(String(level.id).replace("L",""))>currentLevel).map(level=>({value:level.id,label:level.name}));
      if(nextLevels.length)content.append(makeActionForm("Escalar incidencia",[{name:"nivel",label:"Escalar a",options:nextLevels}],"Escalar",async(data)=>{await apiRequest(`/api/incidencias/${incident.id}/escalado`,{method:"POST",body:data});}));
      if(!["resolved","closed"].includes(incident.statusId))content.append(makeResolutionForm(incident,"Intervenir y resolver"));
    }else if(sessionUser.role==="technician"){
      const isUnassigned=!incident.assignedTechnicianId&&!incident.assignedWorkerId;
      if(isUnassigned&&["new","in-progress","waiting-user"].includes(incident.statusId)){
        const ownTechnician=store.technicians.find(tech=>tech.workerId===sessionUser.workerId);
        const activeLoad=store.incidents.filter(item=>(item.assignedTechnicianId===ownTechnician?.id||item.assignedWorkerId===sessionUser.workerId)&&!["resolved","closed"].includes(item.statusId)).length;
        const hasCapacity=ownTechnician?.status==="active"&&ownTechnician?.availability==="available"&&activeLoad<Number(ownTechnician?.maxConcurrentTickets||0);
        if(hasCapacity)content.append(makeActionForm("Incidencia disponible para atención",[],"Tomar incidencia",async()=>{await apiRequest(`/api/incidencias/${incident.id}/tomar`,{method:"POST",body:{}});}));
        else content.append(element("p","detail-action-note","No puedes tomar más incidencias: revisa tu disponibilidad o el límite de casos simultáneos con el responsable de soporte."));
      }else if(!["resolved","closed"].includes(incident.statusId)){
        const statuses=store.catalogs.statuses.filter(status=>["in-progress","waiting-user"].includes(status.id)).map(status=>({value:status.id,label:status.name}));
        content.append(makeActionForm("Actualizar estado",[{name:"statusId",label:"Nuevo estado",options:statuses,value:incident.statusId==="waiting-user"?"waiting-user":"in-progress"}],"Actualizar estado",async(data)=>{await apiRequest(`/api/incidencias/${incident.id}/estado`,{method:"PATCH",body:data});}));
        const currentLevel=Number(String(incident.supportLevelId||"L1").replace("L",""));
        const nextLevels=store.supportLevels.filter(level=>Number(String(level.id).replace("L",""))>currentLevel).map(level=>({value:level.id,label:level.name}));
        if(nextLevels.length)content.append(makeActionForm("Escalar incidencia",[{name:"nivel",label:"Escalar a",options:nextLevels}],"Escalar",async(data)=>{await apiRequest(`/api/incidencias/${incident.id}/escalado`,{method:"POST",body:data});}));
        content.append(makeResolutionForm(incident));
      }
    }else if(sessionUser.role==="employee"&&incident.statusId==="resolved"){
      content.append(makeActionForm("Confirmar solución",[],"Confirmar y cerrar",async()=>{await apiRequest(`/api/incidencias/${incident.id}/confirmacion`,{method:"POST",body:{comentario:"Solución confirmada desde CONEX HELP."}});}));
    }
    content.append(makeCommentForm(incident));
  }

  function renderTable() {
    body.querySelectorAll("tr[data-id]").forEach((row) => row.remove());
    store.incidents.forEach((incident) => {
      const user = lookup(store.users, incident.requesterId) || { fullName: "Usuario desconocido" };
      const dept = lookup(store.departments, user.departmentId);
      const channel = lookup(store.catalogs.channels, incident.channelId);
      const category = lookup(store.catalogs.categories, incident.categoryId);
      const priority = lookup(store.catalogs.priorities, incident.priorityId);
      const level = lookup(store.supportLevels, incident.supportLevelId);
      const status = lookup(store.catalogs.statuses, incident.statusId);
      const technician = lookup(store.technicians, incident.assignedTechnicianId);
      const row = element("tr");
      row.dataset.id = incident.id;
      row.dataset.status = incident.statusId;
      row.dataset.priority = incident.priorityId;
      row.dataset.department = user.departmentId || "";
      row.dataset.channel = incident.channelId;
      row.dataset.assigned = String(Boolean(technician));
      row.tabIndex = 0;
      row.setAttribute("aria-label", `Abrir ${incident.id}: ${incident.description}`);
      const td = (label) => { const cell = element("td"); cell.dataset.label = label; row.append(cell); return cell; };
      const identity = td("ID / solicitante");
      identity.append(element("span", "ticket-id", incident.id));
      const person = element("span", "requester");
      person.append(element("span", "avatar avatar--blue", initials(user.fullName)));
      const who = element("span"); who.append(element("strong", "", user.fullName), element("small", "", dept?.name || "—"));
      person.append(who); identity.append(person);
      const issue = td("Incidencia / canal");
      issue.append(element("span", "issue-title", incident.description));
      const channelLabel = element("span", "channel-label", `${channel?.displayName || channel?.name || "Canal"} · ${category?.name || "General"}`);
      channelLabel.prepend(element("i", `channel-dot channel-dot--${channel?.icon === "mail" ? "mail" : escapeClass(channel?.icon)}`));
      issue.append(channelLabel);
      td("Creación").append(element("span", "date-cell", displayDate(incident.createdAt)));
      td("Prioridad").append(element("span", `priority priority--${escapeClass(priority?.id)}`, priority?.name || "—"));
      td("Nivel").append(element("span", "level-tag", level?.shortName || level?.name || "—"));
      td("Estado").append(element("span", `status status--${escapeClass(status?.style || status?.id)}`, status?.shortName || status?.name || "—"));
      td("Técnico").append(element("span", technician ? "technician" : "empty-value", technician?.fullName || "Sin asignar"));
      td("Cierre").append(element("span", incident.closedAt ? "date-cell" : "empty-value", displayDate(incident.closedAt, false)));
      row.addEventListener("click", () => showDetail(incident.id,{navigateToActions:true}));
      row.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); showDetail(incident.id,{navigateToActions:true}); } });
      body.insertBefore(row, emptyResults);
    });
    applyFilters();
  }

  function showDetail(id,{navigateToActions=false}={}) {
    const incident = store.incidents.find((item) => item.id === id);
    if (!incident) return;
    selectedIncidentId = id;
    const user = lookup(store.users, incident.requesterId) || { fullName: "Usuario desconocido" };
    const department = lookup(store.departments, user.departmentId);
    const channel = lookup(store.catalogs.channels, incident.channelId);
    const priority = lookup(store.catalogs.priorities, incident.priorityId);
    const level = lookup(store.supportLevels, incident.supportLevelId);
    const status = lookup(store.catalogs.statuses, incident.statusId);
    const tech = lookup(store.technicians, incident.assignedTechnicianId);
    const set = (idName, value) => { const node = $(`#${idName}`); if (node) node.textContent = value || "—"; };
    set("detail-id", incident.id); set("detail-issue", incident.description);
    set("detail-requester", user.fullName); set("detail-department", department?.name || "—");
    set("detail-channel", channel?.displayName || channel?.name); set("detail-created", displayDate(incident.createdAt));
    set("detail-priority", priority?.name); set("detail-level", level?.name);
    set("detail-technician", tech?.fullName || "Sin asignar"); set("detail-closed", displayDate(incident.closedAt, false));
    set("detail-resolution", incident.resolution?.text || "Aún no se ha documentado una solución.");
    const confirmation = incident.userConfirmation;
    set("detail-confirmation", confirmation?.text || (confirmation?.confirmed ? "Confirmada" : "Pendiente de confirmación."));
    set("detail-confirmed-by", confirmation?.confirmedById ? `Confirmada por ${personName(confirmation.confirmedById)} · ${displayDate(confirmation.confirmedAt)}` : "—");
    set("detail-close-summary", incident.closedAt ? `Cerrada el ${displayDate(incident.closedAt, false)}` : `Estado actual: ${status?.name || "Abierta"}`);
    renderIncidentActions(incident);
    const badge = $("#detail-status"); badge.textContent = status?.shortName || status?.name || "—";
    badge.className = `status status--${escapeClass(status?.style || status?.id)}`;
    $("#detail-avatar").textContent = initials(user.fullName);
    $("#detail-observation-count").textContent = `${incident.observations.length} actualizacion${incident.observations.length === 1 ? "" : "es"}`;
    const timeline = $("#detail-timeline"); timeline.replaceChildren();
    [...incident.observations].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)).forEach((observation) => {
      const li = element("li");
      li.append(element("span", `timeline__marker${observation.kind === "cierre" ? " timeline__marker--teal" : ""}`));
      const content = element("div");
      const heading = element("div", "timeline__title");
      const actionLabel=actionLabels[observation.kind]||String(observation.kind||"Actualización").replaceAll("-", " ").replace(/^./, (letter) => letter.toUpperCase());
      const actorRole=roleLabels[observation.authorRole]||"Usuario";
      heading.append(element("strong", "", `${actionLabel} · ${actorRole}`));
      heading.append(element("time", "", displayDate(observation.createdAt)));
      const oldStatus=lookup(store.catalogs.statuses,observation.oldValue)?.name||observation.oldValue;
      const newStatus=lookup(store.catalogs.statuses,observation.newValue)?.name||observation.newValue;
      const changeText=oldStatus&&newStatus?`Estado: ${oldStatus} → ${newStatus}`:observation.text;
      content.append(heading, element("p", "", `${personName(observation.authorId)}: ${changeText}`));
      li.append(content); timeline.append(li);
    });
    document.querySelectorAll("#ticket-rows tr[data-id]").forEach((row) => row.classList.toggle("ticket-row--selected", row.dataset.id === id));
    if(navigateToActions){
      const actions=$("#detail-actions");
      requestAnimationFrame(()=>actions?.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"center"}));
    }
  }

  function renderSummary() {
    const count = (id) => store.incidents.filter((ticket) => ticket.statusId === id).length;
    const metrics = { "#metric-open": store.incidents.filter((t) => !["closed", "resolved"].includes(t.statusId)).length,
      "#metric-unassigned": store.incidents.filter((t) => !t.assignedTechnicianId && !t.assignedWorkerId && !["closed", "resolved"].includes(t.statusId)).length,
      "#metric-progress": count("in-progress"), "#metric-waiting": count("waiting-user"), "#metric-closed": count("closed") };
    Object.entries(metrics).forEach(([selector, value]) => { if ($(selector)) $(selector).textContent = value; });
    $("#nav-ticket-count").textContent = store.incidents.length;
    renderReports(); renderTeam();
  }
  function renderReports() {
    const groups = [
      ["#report-status", store.catalogs.statuses, (ticket) => ticket.statusId, "status"],
      ["#report-priority", store.catalogs.priorities, (ticket) => ticket.priorityId, "priority"]
    ];
    groups.forEach(([selector, catalog, getId, type]) => {
      const list = $(selector); list.replaceChildren();
      catalog.forEach((item) => {
        const count = store.incidents.filter((ticket) => getId(ticket) === item.id).length;
        const li = element("li", `report-row report-row--${type}`);
        li.append(element("span", "", item.name));
        const bar = element("span", "report-bar"); const fill = element("i");
        fill.style.width = `${store.incidents.length ? (count / store.incidents.length) * 100 : 0}%`;
        bar.append(fill); li.append(bar, element("strong", "", String(count))); list.append(li);
      });
    });
  }
  function renderTeam() {
    const grid = $("#team-grid"); grid.replaceChildren();
    store.technicians.forEach((tech) => {
      const card = element("article", "team-card");
      card.append(element("span", "avatar avatar--blue", initials(tech.fullName)));
      const info = element("div");
      info.append(element("h3", "", tech.fullName));
      const level = lookup(store.supportLevels, tech.supportLevelId);
      info.append(element("p", "", `${tech.team} · ${level?.name || "Soporte"} · ${tech.availability==="available"?"Disponible":"Ocupado"}`));
      card.append(info);
      const load = element("span", "team-load");
      const current=store.technicianWorkload?.find(item=>item.id===tech.id||item.workerId===tech.workerId);
      const count=current?.currentLoad??store.incidents.filter((t) => t.assignedTechnicianId === tech.id && !["closed","resolved"].includes(t.statusId)).length;
      const capacity=current?.capacity??tech.maxConcurrentTickets??0;
      load.append(element("strong", "", `${count}/${capacity||"—"}`), element("small", "", "casos activos"));
      const bar=element("span","team-load__bar");const fill=element("i");fill.style.width=`${current?.loadPercent??(capacity?Math.min(100,Math.round(count/capacity*100)):0)}%`;bar.append(fill);load.append(bar);
      card.append(load); grid.append(card);
    });
  }
  function applyFilters() {
    if (!store) return;
    const query = normalize(search.value.trim());
    visibleIncidents = [...body.querySelectorAll("tr[data-id]")].filter((row) => {
      const match = normalize(row.textContent).includes(query)
        && (!filters.status || filters.status.value === "all" || row.dataset.status === filters.status.value)
        && (!filters.priority || filters.priority.value === "all" || row.dataset.priority === filters.priority.value)
        && (!filters.department || filters.department.value === "all" || row.dataset.department === filters.department.value)
        && (!filters.channel || filters.channel.value === "all" || row.dataset.channel === filters.channel.value)
        && (quickFilter === "all" || (quickFilter === "unassigned" && row.dataset.assigned === "false") || (quickFilter === "waiting-user" && row.dataset.status === "waiting-user"));
      row.hidden = !match; return match;
    });
    emptyResults.hidden = visibleIncidents.length > 0;
    $("#results-count").textContent = `Mostrando ${visibleIncidents.length} de ${store.incidents.length} incidencias`;
  }
  function resetFilters() {
    search.value = ""; Object.values(filters).forEach((select) => { if (select) select.value = "all"; });
    quickFilter = "all"; quickButtons.forEach((button) => {
      const active = button.dataset.quickFilter === "all";
      button.classList.toggle("filter-chip--active", active); button.setAttribute("aria-pressed", String(active));
    }); applyFilters();
  }
  $("#refresh-tickets")?.addEventListener("click",async(event)=>{
    const button=event.currentTarget;button.disabled=true;const originalText=button.textContent;button.textContent="Actualizando…";
    try{await loadStore();}catch(error){$("#results-count").textContent="No se pudo actualizar: "+error.message;}
    finally{button.disabled=false;button.textContent=originalText;}
  });
  function setQuickFilter(value) {
    quickFilter = value; quickButtons.forEach((button) => {
      const active = button.dataset.quickFilter === value;
      button.classList.toggle("filter-chip--active", active); button.setAttribute("aria-pressed", String(active));
    }); applyFilters();
  }
  async function loadStore() {
    store = await apiRequest("/api/incidencias");
    store.technicianWorkload=managementRoles.includes(sessionUser.role)?await apiRequest("/api/tecnicos/carga"):[];
    store.requesters=managementRoles.includes(sessionUser.role)?await apiRequest("/api/trabajadores?rol=employee"):[];
    fillCatalogControls(); renderTable(); renderSummary();
    if (store.incidents.some((incident) => incident.id === selectedIncidentId)) showDetail(selectedIncidentId);
    else if (store.incidents[0]) showDetail(store.incidents[0].id);
  }

  $("#open-ticket-form")?.addEventListener("click", () => dialog.showModal());
  requesterInput?.addEventListener("change",()=>{
    if(!managementRoles.includes(sessionUser.role))return;
    const requester=store.requesters?.find(item=>item.id===requesterInput.value);
    const department=$("#department");
    if(requester&&department&&[...department.options].some(option=>option.value===requester.departmentId))department.value=requester.departmentId;
  });
  $("#close-ticket-form")?.addEventListener("click", () => dialog.close());
  $("#open-help-assistant")?.addEventListener("click", () => $("#asistente-ayuda").showModal());
  $("#close-help-assistant")?.addEventListener("click", () => $("#asistente-ayuda").close());
  document.querySelectorAll('a[href="#nueva-incidencia"]').forEach((link) => link.addEventListener("click", (event) => { event.preventDefault(); dialog.showModal(); }));
  document.querySelectorAll("[data-open-help]").forEach((link) => link.addEventListener("click", (event) => { event.preventDefault(); $("#asistente-ayuda").showModal(); }));
  Object.values(filters).forEach((select) => select?.addEventListener("change", applyFilters));
  search?.addEventListener("input", applyFilters);
  quickButtons.forEach((button) => button.addEventListener("click", () => setQuickFilter(button.dataset.quickFilter)));
  $("#reset-filters")?.addEventListener("click", resetFilters);
  document.querySelectorAll(".sidebar__nav [data-view]").forEach((link) => link.addEventListener("click", (event) => {
    event.preventDefault(); document.querySelectorAll(".sidebar__nav .nav-link").forEach((item) => { item.classList.remove("nav-link--active"); item.removeAttribute("aria-current"); });
    link.classList.add("nav-link--active"); link.setAttribute("aria-current", "page");
    if (link.dataset.view === "dashboard" || link.dataset.view === "tickets") resetFilters();
    if (link.dataset.view === "waiting") { resetFilters(); filters.status.value = "waiting-user"; applyFilters(); }
    document.querySelector(link.getAttribute("href"))?.scrollIntoView({ behavior: "smooth", block: "start" });
  }));

  const answerFor = (question) => {
    const q = normalize(question);
    if (/registr|crear|reportar/.test(q)) return "Pulsa Nueva incidencia, completa los campos y guarda. El ticket queda disponible para soporte; en modo demo se conserva localmente en el archivo JSON y no se envía por canales externos.";
    if (/prioridad/.test(q)) return "Alta: servicio importante detenido o varias personas afectadas. Media: tarea limitada con alternativa. Baja: consulta que no impide continuar.";
    if (/estado|pendiente|cerr/.test(q)) return "Nueva: falta iniciar. En atención: soporte trabaja. Pendiente de usuario: falta información. Resuelta: solución documentada. Cerrada: solución confirmada.";
    if (/nivel|escalar/.test(q)) return "Nivel 1 atiende problemas habituales, Nivel 2 requiere especialidad y Nivel 3 aborda casos complejos. Registra el motivo al escalar.";
    if (/filtro|buscar|cola/.test(q)) return "Puedes combinar búsqueda, estado, prioridad, departamento y canal. Usa Limpiar filtros para restablecer la cola.";
    if (/canal|correo|whatsapp|telefono|formulario/.test(q)) return "Selecciona el canal por el que llegó la solicitud al registrarla. La captura es manual en esta primera versión.";
    return "Puedo orientar sobre registro, prioridades, estados, filtros, canales y niveles de soporte.";
  };
  const messages = $("#assistant-messages");
  const ask = (text) => { if (!text.trim()) return; messages.append(element("p", "assistant-message assistant-message--user", text), element("p", "assistant-message assistant-message--bot", answerFor(text))); messages.scrollTop = messages.scrollHeight; };
  document.querySelectorAll("[data-help-question]").forEach((button) => button.addEventListener("click", () => ask(button.dataset.helpQuestion)));
  $("#assistant-form")?.addEventListener("submit", (event) => { event.preventDefault(); const input = $("#assistant-question"); ask(input.value); input.value = ""; input.focus(); });
  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]'); submit.disabled = true;
    try {
      const response = await fetch("/api/incidencias", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + accessToken, "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      const result = await response.json();
      if (response.status === 401) { sessionStorage.clear(); window.location.replace("/login.html"); throw new Error("La sesión caducó."); }
      if (!response.ok) throw new Error(result.error || "No se pudo registrar la incidencia.");
      if (!result.incident) throw new Error("El servidor no devolvió la incidencia creada.");
      store.incidents.unshift(result.incident);
      form.reset();
      if(requesterInput&&sessionUser.role==="employee")requesterInput.value=sessionUser.workerId||"";
      renderTable(); renderSummary(); showDetail(result.incident.id); dialog.close();
      $("#results-count").textContent = "Incidencia " + result.incident.id + " registrada correctamente."
    } catch (error) { window.alert(error.message); }
    finally { submit.disabled = false; }
  });
  loadStore().catch((error) => { $("#results-count").textContent = `${error.message} Inicia el servidor con npm start.`; emptyResults.hidden = false; });
});




