---
name: make-car
description: 给“虚拟车库”这个 3D 地下车库做一辆车，或者修一辆停不进去的车。要做、改、检查 cars/ 下面的车，或者把现成的模型、照片变成能停进车库的车时使用。
---

# 做一辆能停进车库的车

目标是一个 `cars/<名字>/` 文件夹，能通过 `npm run check cars/<名字>`。格式全在 [FORMAT.md](FORMAT.md)，**先读完它**再动手。

## 先问清楚

- 什么车，哪一年的，什么颜色。同一个名字的车，几代之间差很多。
- 有没有照片。最好有正前、正后、正侧和斜前方，加上仪表台和座椅。
- 有没有现成的模型和录音，来自哪里，允许怎么用。
- 网页给谁看，会不会公开。要公开，就不用真的车牌号，不描别人的车标，也不用不许转发的模型和录音。

照片里的车牌、人脸和住址不要写进任何文件。

## 分几步做，每一步都能停进去看

1. **外壳**。只有外壳和 `car.json` 就能停进车库。先查准车长、车宽、车高和轴距，再开始做。
2. **拆开**。轮子、车门、前盖、后备箱各成一个节点，原点放到车轴和铰链上。
3. **材质**。车漆、玻璃、橡胶、电镀分开。车灯和镜面用规定的名字。
4. **内饰**。座椅、仪表台、方向盘、门内板、车顶内衬，再加 `eye_1`、`eye_2`。
5. **声音**。自己录最好。用别人的，只用写明允许的，并记下作者和网址。

每一步之后都检查一遍，在网页里看一眼，再请车主看。车主认得出自己的车，比三角形多不多重要。

## 外壳从哪里来

- **照着照片建模**（Blender，或者 Python 里的 `bpy`）：最干净，零件天生就是分开的。四辆样车也是在 `bpy` 里用程序做的，只是没有照着哪一辆车的照片。[examples](examples/README.md) 里有做法和最费时间的地方，常用的零件（钣金、座椅、轮子、管子）在 [carkit.py](carkit.py)，皮、布、塑料的颗粒和仪表、缝线这些画在 [surfaces.py](surfaces.py) 和 [motifs.py](motifs.py)。
- **照片生成模型**：快，但通常是一整块，车门要自己沿着门缝切开，轮子最好重做。先读那个工具的许可，有的不许在某些地区使用，有的要求标明是机器生成的。
- **现成的模型**：看清许可。车模网站上的许可常常不许放进公开的网页。

## Blender 里的做法

车头朝 -Y，车顶朝 +Z，车的左边是 +X，单位是米。对象的名字就是节点的名字。

不用先装 Blender。装好 [uv](https://docs.astral.sh/uv/) 以后，一行就能运行下面这样的脚本，缺的东西它自己装（第一次要下载几百 MB）：

```bash
uv run --no-project --python 3.13 --with bpy car.py
```

```python
import bpy
from mathutils import Matrix, Vector


def set_hinge(name, point):
    """把原点移到铰链或车轴上，形状不动。"""
    part = bpy.data.objects[name]
    bpy.context.view_layer.update()
    to_point = Matrix.Translation(Vector(point))
    part.data.transform(to_point.inverted() @ part.matrix_world)
    part.matrix_world = to_point


def add_eye(name, point):
    """眼睛的位置，是个空对象。"""
    eye = bpy.data.objects.new(name, None)
    eye.location = point
    bpy.context.scene.collection.objects.link(eye)


set_hinge('door_fl', (0.80, -0.90, 0.60))
set_hinge('hood', (0, -0.95, 0.84))
set_hinge('hatch', (0, 1.20, 1.45))
set_hinge('wheel_fl', (0.72, -1.30, 0.30))
add_eye('eye_1', (0.36, 0.15, 1.20))
add_eye('eye_2', (0.36, 0.95, 1.22))

bpy.ops.export_scene.gltf(
    filepath='car-raw.glb',
    export_format='GLB',
    export_yup=True,
    export_apply=True,
    export_animations=False,
)
```

数字要换成这辆车的。有修改器的对象先应用修改器，再用 `set_hinge`。

## 压缩和检查

```bash
npm install                                      # 只要一次，装好这里用到的全部工具
npm run pack car-raw.glb cars/名字/car.glb       # 压缩形状，不动铰链
npm run check cars/名字
npm run cloth                                    # 只有盖绒布的车需要
```

- 不要直接用 `gltf-transform` 命令的 `meshopt` 或 `optimize`。它们会挪动节点的原点，车门就不再绕着铰链转。
- 检查的结果里，✗ 必须改，! 值得看一眼，· 是这辆车没有的东西，不是错。

## 编一块车牌

用 `carkit.py` 做的车，一行就能挂上一块车牌，前后各一次。中间两个数是离车中心多远（前面是负的）、离地多高，最后一个是上边往外倾多少弧度，不写就是竖直的：

```python
body.join(number_plate("江C36172", -2.172, 0.478, 0.06))  # 前
hatch.join(number_plate("江C36172", 2.300, 0.752))  # 后
```

- 七个字是蓝牌，八个字是新能源车的绿牌。尺寸、字距和颜色照着 GA 36-2018。
- 省份用现实里没有的字，就不会撞上谁家的车。“江”是电视剧里常用的，《蜗居》和《白夜追凶》里都有。不要用 31 个省、自治区、直辖市的简称，也不要用军、警、使、领、学、挂、港、澳、试、超这些真的车牌上有的字。
- 号码里没有字母 I 和 O。绿牌第三个字是字母，纯电动车用 D。
- 车主想挂自己家的真车牌，先提醒：网页一公开，谁都看得见。

## 在网页里看

把名字写进 `garage.json`，运行 `python3 -m http.server 8000`，打开 http://localhost:8000 ，逐样看过去：

- 停在车位里不歪，轮子贴地，和旁边的车比大小合适。
- 点车，开到转盘上。每扇门、前盖、后备箱都点一下，铰链那条边不能离开车身。
- 推一下，轮子往前转。
- 关掉顶灯，大灯照地，尾灯发红。
- 坐进去，每个座位都坐一下。看得见仪表台，头不在车顶外面，后视镜里是车后面。
- 用手机再看一遍。

## 常见的错

| 看见的               | 原因                                          |
| -------------------- | --------------------------------------------- |
| 车头朝着墙           | 模型朝反了。车头要朝 glTF 的 +Z               |
| 门飞出去             | 原点没有放在铰链上                            |
| 左右的门反了         | 左右按坐在车里的人算                          |
| 车身发黑             | 金属度太高，或者没有法线                      |
| 坐进去看得见车外的墙 | 没有门内板或车顶内衬，或者这些面朝外          |
| 灯罩整块发白         | `lamp_head` 用在了灯罩上，只给灯泡和反光碗用  |
| 车没能开进来         | `car.json` 多了逗号，或者文件名不对。运行检查 |
