import { Component } from "react";

import ProjectService from "../../Application/Project/ProjectService";
import NewDialog from "../NewDialog/newDialog";
import OpenDialog from "../OpenDialog/openDialog";
import SaveDialog from "../SaveDialog/saveDialog";

import { SessionUser } from "@variamosple/variamos-components";
import "./NavBar.css";
import { RoleEnum } from "../../Domain/ProductLineEngineering/Enums/roleEnum";

interface Props {
  projectService: ProjectService;
}
type SimVariable = {
  key: string;
  type: "number" | "boolean" | "string";
  value: any;
};

interface State {
  firstName: string;
  show_save_modal: boolean;
  show_open_modal: boolean;
  show_new_modal: boolean;
  show_sim_modal: boolean;
  sim_variables: SimVariable[];
  user?: SessionUser;
}

class navBar extends Component<Props, State> {
  constructor(props: any) {
    super(props);
    this.state = {
      firstName: "",
      show_save_modal: false,
      show_open_modal: false,
      show_new_modal: false,
      show_sim_modal: false,
      sim_variables: [
        { key: "aqi", type: "number", value: 45 },
        { key: "temperature", type: "number", value: 22 },
        { key: "rain", type: "boolean", value: false }
      ],
    }

    this.exportProject = this.exportProject.bind(this);
    this.deployProject = this.deployProject.bind(this);
    this.refreshNavBar = this.refreshNavBar.bind(this);
  }

  componentDidMount() {
  }

  saveProject() {
    if (this.props.projectService.isGuessUser()) {
      this.exportProject();
      return;
    }
    const projectInfo = this.props.projectService.getProjectInformation();
    const currentUser = this.props.projectService.getUser();

    if (!projectInfo || !projectInfo.id || !currentUser) {
      this.handleShowSaveModal();
      return;
    }
    if (projectInfo.role === RoleEnum.OWNER || projectInfo.role === RoleEnum.EDITOR) {
      this.props.projectService.saveProjectInServer(projectInfo, null, null);
      return;
    }
    if (projectInfo.template) {
      alert("This project is a template. Saving a copy instead.");
      this.handleShowSaveModal();
      return;
    }
    alert("You don't have permission to save this project. Saving a copy instead.");
    this.handleShowSaveModal();
  }

  saveProjectAs() {
    let me = this;
    if (this.props.projectService.isGuessUser()) {
      this.exportProject();
    } else {
      this.handleShowSaveModal();
    }
  }

  newProject() {
    let me = this;
    let userId = this.props.projectService.getUser();
    this.handleShowNewModal();
  }

  openProject() {
    let me = this;
    let userId = this.props.projectService.getUser();
    this.handleShowOpenModal();
  }

  //Modal functions
  handleShowSaveModal() {
    this.setState({ show_save_modal: true });
  }

  handleCloseSaveModal() {
    this.setState({ show_save_modal: false });
  }

  handleShowOpenModal() {
    this.setState({ show_open_modal: true });
  }

  handleCloseOpenModal() {
    this.setState({ show_open_modal: false });
  }

  handleShowNewModal() {
    this.setState({ show_new_modal: true });
  }

  handleCloseNewModal() {
    this.setState({ show_new_modal: false });
  }

  handleShowSimModal() {
    this.setState({ show_sim_modal: true });
  }

  handleCloseSimModal() {
    this.setState({ show_sim_modal: false });
  }

  handleAddVariable() {
    this.setState({
      sim_variables: [...this.state.sim_variables, { key: "nueva_var", type: "number", value: 0 }]
    });
  }

  handleRemoveVariable(index: number) {
    const newVars = [...this.state.sim_variables];
    newVars.splice(index, 1);
    this.setState({ sim_variables: newVars });
  }

  handleVariableChange(index: number, field: "key" | "type" | "value", newValue: any) {
    const newVars = [...this.state.sim_variables];
    const item = newVars[index];
    (item as any)[field] = newValue;
    if (field === "type") {
       if (newValue === "number") item.value = 0;
       if (newValue === "boolean") item.value = false;
       if (newValue === "string") item.value = "";
    }
    this.setState({ sim_variables: newVars });
  }

  applySimulatorContext() {
    const payload = this.state.sim_variables.reduce((acc, curr) => {
      acc[curr.key] = curr.value;
      return acc;
    }, {} as Record<string, any>);

    const url = "http://" + window.location.hostname + ":5005/api/v1/dspl/telemetry";
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(r => r.json())
      .then(data => {
        console.log('[Models@Runtime] Contexto simulado aplicado:', data);
        this.handleCloseSimModal();
      })
      .catch(err => {
        console.error('[Models@Runtime] Error al simular contexto:', err);
        alert("Error al conectar con el Orquestador: " + err.message);
      });
  }

  exportProject() {
    this.props.projectService.exportProject();
  }

  deployProject() {
    this.props.projectService.deployProject();
  }

  refreshNavBar() {
    this.forceUpdate();
  }

  render() {
    return (
      <div className="NavBar">
        <div className="header">
          <a title="New project" onClick={this.newProject.bind(this)}><span><img src="/images/menuIcons/new.png"></img></span></a>{" "}
          <a title="Open project" onClick={this.openProject.bind(this)}><span><img src="/images/menuIcons/open.png"></img></span></a>{" "}
          <a title="Save project" onClick={this.saveProject.bind(this)}><span><img src="/images/menuIcons/save.png"></img></span></a>{" "}
          <a title="Save project as ..." onClick={this.saveProjectAs.bind(this)}><span><img src="/images/menuIcons/saveas.png"></img></span></a>{" "}
          <a title="Download project" onClick={this.exportProject.bind(this)}><span><img src="/images/menuIcons/download.png"></img></span></a>{" "}
          <a title="Deploy project (DSPL - MAPE-K)" onClick={this.deployProject.bind(this)} style={{ cursor: "pointer", fontWeight: "bold", marginLeft: "10px", color: "#007bff" }}><span>Deploy</span></a>{" "}
          <a title="Simular ENV" onClick={this.handleShowSimModal.bind(this)} style={{ cursor: "pointer", fontWeight: "bold", marginLeft: "10px", color: "#28a745" }}><span>Simular ENV</span></a>{" "}
          <a title="Settings" onClick={() =>
            document.getElementById("projectManagement").click()
          }><span><img src="/images/menuIcons/settings.png"></img></span></a>{" "}

          <button
            type="button"
            data-bs-toggle="modal"
            data-bs-target="#staticBackdrop"
            className="nav-bar-variamos"
            id="projectManagement"
            hidden={true}
          >
            Project Management
          </button>
        </div>
        <div>
        </div>

        {/* SIMULADOR DE CONTEXTO MODAL (DINAMICO) */}
        {this.state.show_sim_modal && (
          <div style={{
            position: "fixed", top: 0, left: 0, width: "100%", height: "100%",
            backgroundColor: "rgba(0,0,0,0.5)", zIndex: 9999, display: "flex",
            justifyContent: "center", alignItems: "center"
          }}>
            <div style={{
              backgroundColor: "white", padding: "20px", borderRadius: "10px",
              width: "500px", maxHeight: "80vh", overflowY: "auto", boxShadow: "0 4px 6px rgba(0,0,0,0.1)",
              fontFamily: "Arial, sans-serif"
            }}>
              <h3 style={{ marginTop: 0, color: "#333", borderBottom: "1px solid #eee", paddingBottom: "10px" }}>
                Simulador de Entorno
              </h3>
              <p style={{ fontSize: "12px", color: "#666" }}>
                Agregue, modifique o elimine variables del entorno. Al aplicar, se inyectarán en la telemetría como JSON.
              </p>

              {this.state.sim_variables.map((v, index) => (
                <div key={index} style={{
                  display: "flex", alignItems: "center", gap: "10px", marginBottom: "15px", 
                  padding: "10px", border: "1px solid #ddd", borderRadius: "5px", background: "#f9f9f9"
                }}>
                  <div style={{ flex: 1 }}>
                    <input type="text" value={v.key} placeholder="Nombre variable"
                      onChange={e => this.handleVariableChange(index, "key", e.target.value)}
                      style={{ width: "100%", marginBottom: "5px", padding: "4px" }} 
                    />
                    <select value={v.type} onChange={e => this.handleVariableChange(index, "type", e.target.value)}
                      style={{ width: "100%", padding: "4px" }}>
                      <option value="number">Número</option>
                      <option value="boolean">Verdadero/Falso</option>
                      <option value="string">Texto</option>
                    </select>
                  </div>
                  <div style={{ flex: 1 }}>
                    {v.type === "number" && (
                      <input type="number" value={v.value} 
                        onChange={e => this.handleVariableChange(index, "value", parseFloat(e.target.value))} 
                        style={{ width: "100%", padding: "4px" }} />
                    )}
                    {v.type === "string" && (
                      <input type="text" value={v.value} 
                        onChange={e => this.handleVariableChange(index, "value", e.target.value)} 
                        style={{ width: "100%", padding: "4px" }} />
                    )}
                    {v.type === "boolean" && (
                      <input type="checkbox" checked={v.value} 
                        onChange={e => this.handleVariableChange(index, "value", e.target.checked)} 
                        style={{ width: "20px", height: "20px" }} />
                    )}
                  </div>
                  <button onClick={() => this.handleRemoveVariable(index)}
                    style={{ padding: "5px 10px", background: "#dc3545", color: "white", border: "none", borderRadius: "3px", cursor: "pointer" }}>
                    X
                  </button>
                </div>
              ))}

              <button onClick={this.handleAddVariable.bind(this)}
                style={{ width: "100%", padding: "8px", border: "1px dashed #007bff", background: "transparent", color: "#007bff", borderRadius: "5px", cursor: "pointer", marginBottom: "20px" }}>
                + Agregar Variable
              </button>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", borderTop: "1px solid #eee", paddingTop: "15px" }}>
                <button onClick={this.handleCloseSimModal.bind(this)}
                  style={{ padding: "8px 15px", border: "1px solid #ccc", background: "#f8f9fa", borderRadius: "5px", cursor: "pointer" }}>
                  Cancelar
                </button>
                <button onClick={this.applySimulatorContext.bind(this)}
                  style={{ padding: "8px 15px", border: "none", background: "#28a745", color: "white", borderRadius: "5px", cursor: "pointer", fontWeight: "bold" }}>
                  Aplicar Contexto
                </button>
              </div>
            </div>
          </div>
        )}

        <div>
          {!this.state.show_save_modal ? (
            null
          ) : (
            <SaveDialog show={this.state.show_save_modal} handleCloseCallback={this.handleCloseSaveModal.bind(this)} projectService={this.props.projectService} />
          )}
        </div>
        <div>
          {!this.state.show_open_modal ? (
            null
          ) : (
            <OpenDialog show={this.state.show_open_modal} handleCloseCallback={this.handleCloseOpenModal.bind(this)} projectService={this.props.projectService} />
          )}
        </div>
        <div>
          {!this.state.show_new_modal ? (
            null
          ) : (
            <NewDialog show={this.state.show_new_modal} handleCloseCallback={this.handleCloseNewModal.bind(this)} projectService={this.props.projectService} />
          )}
        </div>
      </div>
    );
  }
}

export default navBar;
