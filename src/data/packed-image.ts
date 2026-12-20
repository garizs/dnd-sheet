/** All consumers, including the component catalogue, use the same locked file. */
export const packedImage = (name:string) => import.meta.env.BASE_URL + "assets/" + name;
