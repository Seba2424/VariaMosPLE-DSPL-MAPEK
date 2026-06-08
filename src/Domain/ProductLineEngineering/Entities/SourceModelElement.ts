import { Relationship } from "./Relationship";
import { Element } from "./Element";

export class SourceModelElement {
  modelId: string;
  elementId: string; 
  constructor(
    modelId: string,
    elementId: string
  ) {
    this.modelId = modelId;
    this.elementId = elementId;
  }
}

//PRIMERO HACER EL DOMINIO, spl, y en base a eso poder contruir un dominio dspl, poder vincularlo con los repositorios, o algun motor de ia, que sea 
//relativamente buena, entonces cuando alfin puda hacer una linea de producto de software en variamos comenzamos a hacer la dspl
//Oscar tiene un dspl lista, que esta con frontend, y micro frontend, que funciona

//generar un modelo o algun tipo de configuracion, que sea agregar una configuracion adicional 