import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { modelBytes } from "./modelFiles";

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** Each call parses its own hierarchy; only the file is shared. */
export async function loadModel(url: string): Promise<GLTF> {
  return loader.parseAsync(await modelBytes(url), "");
}
