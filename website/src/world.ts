import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { clamp, s, mix, shot, mobile, type Orbit } from './camera'
import { state } from './demo'
import { mailroom } from './mail'
import type { createOffice } from './office'

const V = T.Vector3
function surface(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  draw(el.getContext('2d')!)
  const t = new T.CanvasTexture(el)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
function deskTexture() {
  const tex = surface(1200, 675, (c) => {
    c.fillStyle = '#fffdf9'
    c.fillRect(0, 0, 1200, 675)
    c.fillStyle = '#141412'
    c.font = 'bold 32px Arial'
    c.fillText('RunOrgs', 46, 58)
    c.textAlign = 'center'
    c.font = 'bold 52px Arial'
    c.fillText('What would you like to build?', 600, 236)
    c.fillStyle = '#f6f4ee'
    c.beginPath()
    c.roundRect(145, 287, 910, 155, 22)
    c.fill()
    c.fillStyle = '#211f1a'
    c.font = '32px Arial'
    c.textAlign = 'left'
    c.fillText('I want to start a web design agency', 179, 346)
    c.beginPath()
    c.arc(989, 381, 35, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = 'white'
    c.fillText('↑', 981, 391)
    for (let i = 0; i < 3; i++) {
      c.beginPath()
      c.roundRect(170 + i * 290, 481, 260, 49, 25)
      c.strokeStyle = '#aaa'
      c.stroke()
      c.fillStyle = '#3c3a32'
      c.font = '22px Arial'
      c.textAlign = 'center'
      c.fillText(['Web design agency', 'Furniture store', 'Cleaning company'][i], 300 + i * 290, 514)
    }
  })
  tex.flipY = false
  return tex
}
// Soft contact occlusion is independent of the moving daylight shadow.
function interior(scene: T.Scene) {
  const sun = new T.DirectionalLight(0xffefcf, 2.12)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.00017
  sun.shadow.normalBias = 0.009
  sun.shadow.radius = 7
  const sky = new T.HemisphereLight(0xfff9f3, 0xccb69e, 1.48)
  const bulb = new T.PointLight(0xffc071, 0, 1.45, 1.6)
  bulb.position.set(0.497, 1.197, -0.051)
  scene.add(sun, sun.target, sky, bulb)
  const day = { value: 1 },
    morning = { value: 1 }
  const floorMat = new T.MeshStandardMaterial({ color: 0xf6f2eb, roughness: 0.83 })
  floorMat.onBeforeCompile = (shader) => {
    shader.uniforms.day = day
    shader.uniforms.morning = morning
    shader.vertexShader =
      'varying vec3 plan;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nplan=(modelMatrix*vec4(transformed,1.)).xyz;',
      )
    shader.fragmentShader =
      'uniform float day; uniform float morning; varying vec3 plan;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
     #include <color_fragment>
     vec2 q=plan.xz;
     float u=q.x-1.60*q.y-(1.-morning)*2.;
     float v=q.y+.71*q.x;
     float frame=1.-smoothstep(.02,.41,abs(u+2.82));
     float field=1.-smoothstep(-4.67,-3.47,u);
     float edge=smoothstep(2.77,3.93,u);
     float crossbar=1.-smoothstep(.01,.20,abs(v-1.85));
     float shade=min(1.,.74*frame+.95*field+.93*edge+.40*crossbar);
     float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
     diffuseColor.rgb*=1.-(.18*shade*morning+.04*min(length(q)/3.,1.))*day+.012*(grain-.5);
   `,
      )
  }
  const floor = new T.Mesh(new T.PlaneGeometry(500, 500), floorMat)
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.002
  floor.receiveShadow = true
  scene.add(floor)
  const ao = surface(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, 'rgba(42,24,7,.8)')
    g.addColorStop(0.6, 'rgba(46,28,7,.28)')
    g.addColorStop(1, 'rgba(54,30,6,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  const shadow = (x: number, z: number, w: number, h: number, opacity: number, y = 0.001) => {
    const m = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map: ao, transparent: true, depthWrite: false, opacity }),
    )
    m.position.set(x, y, z)
    m.rotation.x = -Math.PI / 2
    scene.add(m)
    return m
  }
  shadow(-1.167, 0.1, 0.59, 0.56, 0.87)
  shadow(0.5, 0.04, 0.76, 0.95, 0.84)
  shadow(0, 0.12, 2.65, 1.88, 0.25)
  shadow(0, 0.19, 0.51, 0.21, 0.33, 0.742)
  shadow(0, -0.2, 0.45, 0.28, 0.39, 0.742)
  const wheels = shadow(-0.1, 0.81, 0.96, 0.82, 0.38)
  for (const z of [-0.3, 0.3]) shadow(-0.74, z, 0.15, 0.14, 0.55)
  const porcelain = new T.Color(0xefece8),
    nightFloor = new T.Color(0x655f5b),
    dawn = new T.Color(0xffefd6),
    noon = new T.Color(0xfff7ee),
    dusk = new T.Color(0xffb370)
  const bg = new T.Color()
  scene.background = bg
  scene.fog = new T.Fog(bg, 107, 149)
  return (hour: number, night: number, p: number, light: boolean, back: number) => {
    const m = 1 - s(hour, 9, 14)
    day.value = 1 - night
    morning.value = m
    const broad = s(p, 0.158, 0.32)
    sun.position.set(-4.23 + 7.5 * s(hour, 9, 19), 5, -1.06 - 2 * broad)
    sun.target.position.z = -broad * 3
    const extent = mix(3.35, 10.5, broad),
      cam = sun.shadow.camera
    cam.left = cam.bottom = -extent
    cam.right = cam.top = extent
    cam.far = 26
    cam.updateProjectionMatrix()
    sun.color
      .copy(noon)
      .lerp(dawn, m * 0.52)
      .lerp(dusk, s(hour, 15, 19))
    sun.intensity = mix(1.63, 0.12, night)
    sky.intensity = mix(1.1, 0.27, night)
    sky.color.set(0xfffaff).lerp(new T.Color(0x9297b1), night)
    scene.environmentIntensity = mix(0.235, 0.09, night)
    floorMat.color.copy(porcelain).lerp(nightFloor, night)
    bg.copy(porcelain).lerp(new T.Color(0x141719), night)
    ;(scene.fog as T.Fog).color.copy(bg)
    bulb.intensity = light ? 0.43 : 0
    wheels.position.z = 0.81 + back
  }
}
// Combine opaque primitives sharing a mechanical pivot. Material colours,
// metalness and roughness travel with the vertices instead of separate draws.
function batchHardware(root: T.Group) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide })
  mat.name = 'Hardware'
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec2 finish; varying vec2 surfaceFinish;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsurfaceFinish=finish;')
    shader.fragmentShader =
      'varying vec2 surfaceFinish;\n' +
      shader.fragmentShader
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=surfaceFinish.x;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=surfaceFinish.y;')
  }
  for (const group of root.children) {
    const parts = group.children.filter(
      (child) =>
        child instanceof T.Mesh &&
        !child.material.map &&
        !['Oak', 'Weave', 'Chrome', 'BulbLit', 'GlassScreen'].includes(child.material.name),
    ) as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[]
    if (parts.length < 2) continue
    const geo = parts.map((o) => {
      const g = o.geometry.clone()
      for (const key of Object.keys(g.attributes))
        if (!['normal', 'position'].includes(key)) g.deleteAttribute(key)
      const n = g.attributes.position.count,
        col = new Float32Array(n * 3),
        props = new Float32Array(n * 2)
      for (let i = 0; i < n; i++) {
        o.material.color.toArray(col, i * 3)
        props[i * 2] = o.material.roughness
        props[i * 2 + 1] = o.material.metalness
      }
      g.setAttribute('color', new T.BufferAttribute(col, 3))
      g.setAttribute('finish', new T.BufferAttribute(props, 2))
      o.updateMatrix()
      return g.applyMatrix4(o.matrix)
    })
    const combined = mergeGeometries(geo)
    geo.forEach((g) => g.dispose())
    if (combined) {
      group.remove(...parts)
      group.add(new T.Mesh(combined, mat))
    }
  }
}

function finishMaterials(root: T.Group) {
  const used = new Set<T.Material>()
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    o.receiveShadow = true
    o.castShadow = /^(Oak|Hardware|Weave|Clay|Olive|Myrtle|Laurel|Bark|Enamel|Chrome|Silver|Gunmetal)$/.test(
      o.material.name,
    )
    const mat = o.material as T.MeshStandardMaterial
    if (used.has(mat)) return
    used.add(mat)
    if (mat.name === 'Chrome') {
      mat.envMapIntensity = 4
      mat.roughness = 0.154
    }
    if (mat.name === 'Oak' || mat.name === 'Weave') {
      const wood = mat.name === 'Oak'
      mat.onBeforeCompile = (shader) => {
        shader.vertexShader =
          'varying vec3 grain;\n' +
          shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ngrain=position;')
        shader.fragmentShader =
          'varying vec3 grain;\n' +
          shader.fragmentShader.replace(
            '#include <color_fragment>',
            `
      #include <color_fragment>
      float fiber=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
      float band=grain.z*380.+sin(grain.z*41.+sin(grain.x*4.2))*2.7+sin(grain.x*13.+grain.z*18.)*.42;
      diffuseColor.rgb *= ${wood ? '1.+sin(band)*.044+sin(band*.25)*.027+fiber*.055' : '1.23+fiber*.21+.04*sin(grain.y*953.)*sin(grain.x*1327.)'};
    `,
          )
      }
      mat.customProgramCacheKey = () => mat.name
    }
  })
}

export async function createWorld(canvas: HTMLCanvasElement) {
  const scene = new T.Scene(),
    phone = mobile()
  const quality = new URLSearchParams(location.search).get('quality')
  let low = quality === 'low' || (!quality && navigator.hardwareConcurrency <= 4)
  const r = new T.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance', alpha: false })
  const camera = new T.PerspectiveCamera(22, 1, 0.055, 230)
  const sky = new RoomEnvironment()
  const pmrem = new T.PMREMGenerator(r)
  scene.environment = pmrem.fromScene(sky, 0.025).texture
  pmrem.dispose()
  sky.dispose()
  r.shadowMap.enabled = true
  r.shadowMap.type = T.PCFShadowMap
  const light = interior(scene),
    ray = new T.Raycaster()
  const { scene: root } = await new GLTFLoader().loadAsync('/models/founder.glb')
  batchHardware(root)
  finishMaterials(root)
  scene.add(root)
  const part = (name: string) => root.getObjectByName(name)!
  const monitor = part('Screen') as T.Mesh
  monitor.position.z += 0.001
  const screenMat = new T.MeshBasicMaterial({ map: deskTexture() })
  monitor.material = screenMat
  const liveTexture = new T.TextureLoader().load('/screens/workstation-dashboard.webp')
  liveTexture.flipY = false
  liveTexture.colorSpace = T.SRGBColorSpace
  const setupTexture = screenMat.map
  const caret = new T.Mesh(new T.PlaneGeometry(0.0012, 0.018), new T.MeshBasicMaterial({ color: 0x111111 }))
  caret.position.set(0.034, 1.072, -0.222)
  scene.add(caret)
  const hitList: T.Object3D[] = []
  const names: Record<string, string> = {
    Chair: 'chair',
    ChairBase: 'chair',
    Lamp: 'lamp',
    Bulb: 'lamp',
    Screen: 'screen',
    Monitor: 'screen',
    DrawerTop: 'drawer',
    Pedestal: 'drawer',
    DrawerMiddle: 'drawer',
    DrawerBottom: 'drawer',
    Tree: 'tree',
    Planter: 'tree',
    Keyboard: 'screen',
    Keys: 'screen',
  }
  for (const [key, action] of Object.entries(names))
    part(key).traverse((o) => {
      if (o instanceof T.Mesh) {
        o.userData.action = action
        hitList.push(o)
      }
    })
  const chair = part('Chair'),
    base = part('ChairBase'),
    tree = part('Tree'),
    drawer = part('DrawerTop'),
    bulb = part('Bulb')
  const original = { rot: chair.rotation.y, z: chair.position.z, d: drawer.position.z }
  const keys = ['KeyE', 'KeyT', 'KeyN'].map((k) => part(k))
  const keyY = keys.map((k) => k.position.y)
  const orbit: Orbit = { yaw: 0, tilt: 0, zoom: 1, focus: null }
  let office: ReturnType<typeof createOffice> | undefined,
    loading = false
  let mail: ReturnType<typeof mailroom> | undefined
  const targets: T.Object3D[] = []
  const late = () => {
    if (loading) return
    loading = true
    import('./office').then((m) => {
      office = m.createOffice(scene, low || phone)
      mail = mailroom(scene, m.positions)
      targets.push(...office.targets, ...mail.targets)
      canvas.dispatchEvent(new Event('built'))
    })
  }
  const interaction = { hover: '', lamp: false, drawer: false, focus: -1, cursor: 0, hired: 0 }
  let focusAmount = 0,
    previousProgress = 0,
    pressure = 0,
    swivel = 0,
    slide = 0,
    last = 0,
    limit = low ? 1 : phone ? 1.25 : 1.75
  const poster = quality === 'poster'
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    camera.aspect = w / h
    r.setPixelRatio(poster ? 1.5 : Math.min(Math.max(devicePixelRatio, low ? 1 : 1.2), limit))
    r.setSize(w, h, false)
  }
  resize()
  function draw(p: number, time: number, night: number, reduced: boolean, exploring: boolean) {
    const dt = Math.min(0.1, time - last)
    last = time
    if (p > 0.018) late()
    const { hover, cursor } = interaction
    const back = 0.29 * s(p, 0.02, 0.084) * (1 - s(p, 0.142, 0.184))
    const damp = (from: number, to: number) => mix(from, to, reduced ? 1 : 1 - Math.exp(-dt * 10))
    swivel = damp(swivel, hover === 'chair' ? -0.18 : 0)
    slide = damp(slide, interaction.drawer ? 0.219 : hover === 'drawer' ? 0.037 : 0)
    drawer.position.z = original.d + slide
    tree.rotation.z = reduced ? 0 : Math.sin(time * 1.5) * (hover === 'tree' ? 0.012 : 0.0018)
    base.position.z = chair.position.z = original.z + back
    chair.rotation.y = original.rot + swivel - 0.24 * night + (reduced ? 0 : 0.032 * Math.exp(-time * 2))
    const lit = interaction.lamp && !night
    light(state.hour, night, p, lit, back)
    bulb.traverse((o) => {
      if (o instanceof T.Mesh) o.material.emissiveIntensity = lit ? 3 : 0.1
    })
    screenMat.color.setScalar(night > 0.76 ? 0.016 : hover === 'screen' ? 1.2 : 0.93)
    screenMat.map = p < 0.16 || !liveTexture.image ? setupTexture : liveTexture
    caret.visible = !reduced && time % 1 < 0.54 && p < 0.071
    keys.forEach(
      (o, i) =>
        (o.position.y =
          keyY[i] - (p > 0.048 && p < 0.15 && !reduced ? 0.003 * Math.max(0, Math.sin(time * 17 + i * 2.1)) : 0)),
    )
    shot(camera, p, orbit, cursor, mobile())
    if (exploring) {
      camera.projectionMatrix.elements[8] = 0
      camera.projectionMatrix.elements[9] = 0
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    }
    focusAmount = reduced ? 0 : damp(focusAmount, interaction.focus >= 0 ? 1 : 0)
    if (focusAmount > 0.001 && orbit.focus) {
      const target = orbit.focus,
        zoom = (interaction.focus >= 0 ? 0.6 : 0.58) * focusAmount
      const look = camera.quaternion.clone()
      camera.position.lerp(new V(target.x + 0.84, 2.1, target.z + 2.65), zoom)
      camera.lookAt(target)
      camera.quaternion.slerp(look, 1 - zoom)
      camera.projectionMatrix.elements[8] *= 1 - zoom
      camera.projectionMatrix.elements[9] *= 1 - zoom
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
      camera.updateMatrixWorld()
    }
    if (poster && p > 0.3 && p < 0.85) {
      camera.projectionMatrix.elements[8] = 0
      camera.projectionMatrix.elements[9] = 0
      camera.projectionMatrix.elements[0] *= 1.42
      camera.projectionMatrix.elements[5] *= 1.42
    }
    office?.update(p, time, night, interaction.hired, interaction.focus, reduced, state.hour)
    mail?.update(p, time, hover, reduced)
    r.render(scene, camera)
    canvas.dataset.draws = String(r.info.render.calls)
    if (!poster && dt > 0.045 && p > 0.17 && p < 0.95 && p !== previousProgress) {
      if (++pressure === 18 && limit > 1) {
        limit = 1
        resize()
      }
      if (pressure === 44) {
        limit = 0.83
        r.shadowMap.autoUpdate = false
        resize()
      }
    } else pressure = Math.max(0, pressure - 1)
    previousProgress = p
    if (!r.shadowMap.autoUpdate && Math.floor(time * 10) % 3 === 0) r.shadowMap.needsUpdate = true
  }
  function pick(x: number, y: number) {
    const box = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2((2 * (x - box.left)) / box.width - 1, 1 - (2 * (y - box.top)) / box.height),
      camera,
    )
    const found = ray.intersectObjects([...hitList, ...targets.filter((t) => t.visible)], false)[0]
    return found?.object?.userData as { action: string; id?: number } | undefined
  }
  function project(x: number, y: number, z: number) {
    const v = new V(x, y, z).project(camera)
    return [(v.x + 1) * 0.5 * canvas.clientWidth, (1 - v.y) * 0.5 * canvas.clientHeight]
  }
  return {
    draw,
    late,
    resize,
    interaction,
    orbit,
    pick,
    project,
    cameraTarget: (x: number, y: number, z: number) => new V(x, y, z),
    send: (name: string, time: number) => mail?.send(name, time),
    get count() {
      return office?.count || 0
    },
    get ready() {
      return !!office
    },
  }
}
export type World = Awaited<ReturnType<typeof createWorld>>
