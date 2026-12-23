import { Image, ImageSourcePropType } from "react-native";
import Svg, { G, Path, Rect } from "react-native-svg";

const framingGuides = {
  diagonalFrontDriver: "M28 101V80Q28 71 37 65L52 39Q56 31 68 30L115 27Q135 27 148 41L169 63Q179 70 180 82V99L143 111H44ZM40 65L68 59L78 35M68 59L127 59L145 40M127 59L158 71M32 76L51 76L58 85H33M94 78H119L110 88H83ZM59 94H116M42 104V111Q42 115 49 115H60V109M155 107V113H168Q173 113 173 106M145 74L133 108",
  diagonalRearPassenger: "M20 84Q20 73 33 66L51 42Q60 30 78 28L119 31Q133 32 141 42L155 65Q169 71 173 82V104L150 110L57 105L20 95ZM34 65L73 57L61 39M73 57L142 62L132 40M73 57L61 104M79 70L154 76M79 77L97 80V87L79 84ZM137 82L157 83V91L136 89ZM75 95L160 100M29 98V107H42V102M143 110V115H157V109",
  plateOrChassis: "M28 98V76Q28 67 40 62L54 40Q61 31 73 31H127Q139 31 146 40L160 62Q172 67 172 76V98ZM40 62H160M38 71L62 77L69 85H40ZM162 71L138 77L131 85H160ZM80 77H120V90H80ZM28 98V109H52V98M148 98V109H172V98",
  workOrder: "M71 34H126L146 54V112H54V34H71ZM126 34V54H146M68 65H132M68 78H132M68 91H107",
  document: "M55 33H129L145 49V113H55ZM129 33V49H145M69 64H130M69 77H130M69 90H110M69 102H104",
  km: "M43 92A57 57 0 0 1 157 92M100 83L123 55M53 79L63 82M64 59L72 66M100 44V54M137 59L129 66M147 79L137 82M78 96H122V108H78Z",
  chassis: "M39 54H161V96H39ZM49 63H151V87H49ZM59 70V80M65 70V80M73 70V80M81 70V80M88 70V80M96 70V80M104 70V80M111 70V80M119 70V80M127 70V80M135 70V80M142 70V80",
} as const;

export type VehiclePhotoGuideType = keyof typeof framingGuides;

const referencePhotos: Partial<Record<VehiclePhotoGuideType, ImageSourcePropType>> = {
  diagonalFrontDriver: require("@/assets/diagonal_dianteira.jpg"),
  diagonalRearPassenger: require("@/assets/diagonal_traseira.jpg"),
  plateOrChassis: require("@/assets/foto_placa.jpg"),
  workOrder: require("@/assets/ordem_servico.jpg"),
  chassis: require("@/assets/foto_chassi.jpg"),
};

export function VehiclePhotoGuide({ type }: { type: VehiclePhotoGuideType }) {
  const reference = referencePhotos[type];
  if (reference) return <Image source={reference} resizeMode="contain" style={{ width: "98%", height: "84%" }} accessible={false} />;
  return (
    <Svg width="98%" height="84%" viewBox="0 0 200 145" accessible={false}>
      <G fill="none" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M14 35V16H34 M166 16H186V35 M14 110V130H34 M166 130H186V110" stroke="#94a3b8" />
        <Path d={framingGuides[type]} stroke="#ffffff" />
        {type === "plateOrChassis" && (
          <Rect x={77} y={74} width={46} height={19} rx={3} stroke="#facc15" />
        )}
      </G>
    </Svg>
  );
}
